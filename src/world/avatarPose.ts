/**
 * The avatar's procedural animation as pure math (no three): given how the walker is moving,
 * where the limbs are. Angles are rotations about X in radians, negative = swung forward
 * (the avatar faces its local +Z). Avatar.tsx applies them to the rig.
 */

export type Locomotion = {
  /** Signed speed along the heading, m/s (negative when backing up). */
  forward: number;
  /** Vertical velocity, m/s. */
  vy: number;
};

export type PoseState = {
  /** Stride phase, radians. */
  phase: number;
  /** 0..1 blends, smoothed so the pose never snaps. */
  walk: number;
  run: number;
  air: number;
};

export type Pose = {
  legL: number;
  legR: number;
  armL: number;
  armR: number;
  /** Upper body lean (positive = forward) and the whole rig's vertical bob, m. */
  lean: number;
  bob: number;
  /** Breathing: chest scale delta while standing. */
  breath: number;
  /** Head nod, radians. */
  head: number;
};

/** Where walking turns into running (m/s; ecctrl's walk is 5.5, run 9). */
const WALK_FULL = 5.5;
const RUN_FULL = 9;
/** Leaving the ground: going up faster than this, or falling faster than this, counts as airborne. */
const AIR_UP = 1;
const AIR_DOWN = -2.5;

export const initialPose = (): PoseState => ({ phase: 0, walk: 0, run: 0, air: 0 });

const approach = (from: number, to: number, rate: number, dt: number) => from + (to - from) * Math.min(1, rate * dt);
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Advances the state by dt and returns the limb angles for it. */
export function stepPose(s: PoseState, move: Locomotion, dt: number, time: number): Pose {
  const speed = Math.abs(move.forward);
  const airborne = move.vy > AIR_UP || move.vy < AIR_DOWN;
  s.air = approach(s.air, airborne ? 1 : 0, 12, dt);
  s.walk = approach(s.walk, clamp01(speed / WALK_FULL) * (airborne ? 0 : 1), 14, dt);
  s.run = approach(s.run, clamp01((speed - WALK_FULL) / (RUN_FULL - WALK_FULL)) * (airborne ? 0 : 1), 10, dt);
  // Stride rate climbs with speed; backing up runs the cycle in reverse.
  const dir = move.forward < 0 ? -1 : 1;
  s.phase += dir * dt * (3 + speed * 1.15) * (1 - s.air);

  const swing = Math.sin(s.phase);
  const amp = 0.55 + 0.5 * s.run;
  const grounded = 1 - s.air;
  const legTuck = 0.9 * s.air;
  return {
    legL: -swing * amp * s.walk * grounded - legTuck * 0.5,
    legR: swing * amp * s.walk * grounded + legTuck * 0.2,
    // Arms counter-swing the legs; running pumps them harder, and a jump throws them up.
    armL: swing * amp * 0.9 * s.walk * grounded - 1.9 * s.air,
    armR: -swing * amp * 0.9 * s.walk * grounded - 1.9 * s.air,
    lean: 0.06 * s.walk + 0.14 * s.run + 0.1 * s.air * (move.vy > 0 ? -1 : 1),
    bob: Math.abs(Math.cos(s.phase)) * (0.025 + 0.03 * s.run) * s.walk * grounded,
    breath: Math.sin(time * 2.2) * 0.012 * (1 - s.walk),
    head: -0.05 * s.run + 0.1 * s.air * (move.vy > 0 ? -1 : 1),
  };
}
