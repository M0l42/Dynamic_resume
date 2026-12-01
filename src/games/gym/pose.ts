import { Quaternion, Vector3 } from "three";
import type { AvatarPose } from "../../world/avatarPose";
import { CLIMB_SCALE } from "../../controllers/climbPose";

/**
 * How the avatar looks on each gym station (not game rules: see ./logic): where its body is
 * and where its hands and feet go, as the set's rep goes up and down. All in the station's
 * own frame (x across, y up, z along it), turned into the world by its yaw. The avatar's
 * measurements (the model drawn at the climber's size, 1.3 m times CLIMB_SCALE): pelvis 0.986 above
 * the soles, shoulders 1.515, an arm reaches 0.58 from the shoulder, a leg 0.93 from the hip.
 */

export type StationFrame = { at: readonly [number, number, number]; yaw: number };
export type Kind = "bench" | "pullup" | "squat" | "treadmill";

/** Heights the stations' bars sit at, in their frames, so the view and the pose agree. */
export const BENCH = { top: 0.56, rackedBar: 1.35, lockedBar: 1.2, barDrop: 0.25, barZ: -0.2 };
export const SQUAT = { bar: 1.6, drop: 0.43 };
/** The pull-up: how far the pelvis rises (the chin ends over the bar) and how far behind the bar the body hangs. */
export const PULLUP = { bar: 2.5, rise: 0.58, behind: -0.22 };

const UP = new Vector3(0, 1, 0);
const PELVIS = 0.68 * CLIMB_SCALE;
const SHOULDERS = 1.045 * CLIMB_SCALE;
const ARM = 0.4 * CLIMB_SCALE;

/** Station-local to world. */
class Frame {
  readonly yaw: Quaternion;
  private readonly origin: Vector3;
  constructor(f: StationFrame) {
    this.yaw = new Quaternion().setFromAxisAngle(UP, f.yaw);
    this.origin = new Vector3(...f.at);
  }
  at(out: Vector3, x: number, y: number, z: number): Vector3 {
    return out.set(x, y, z).applyQuaternion(this.yaw).add(this.origin);
  }
  /** A direction (not a point) in the station's frame, in the world. */
  dir(out: Vector3, x: number, y: number, z: number): Vector3 {
    return out.set(x, y, z).applyQuaternion(this.yaw);
  }
}

/**
 * The pose for a station, reusing the same objects every frame. `p` is how far into a rep
 * (0 at the start and end, 1 at its deepest or highest); `speed` is the treadmill's, in m/s.
 */
export function stationPose(kind: Kind, frame: StationFrame): (p: number, speed: number) => AvatarPose {
  const f = new Frame(frame);
  const pose: AvatarPose = { origin: new Vector3(), quaternion: new Quaternion(), hands: { left: new Vector3(), right: new Vector3() }, feet: { left: new Vector3(), right: new Vector3() }, focus: new Vector3(), lock: true, scale: CLIMB_SCALE };
  const hands = pose.hands as { left: Vector3; right: Vector3 };
  const feet = pose.feet as { left: Vector3; right: Vector3 };
  const pelvis = (pose.pelvis = new Vector3());
  const poles = (pose.poles = { handLeft: new Vector3(), handRight: new Vector3(), footLeft: new Vector3(), footRight: new Vector3() });
  const lie = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

  if (kind === "bench") {
    // On its back, head toward the rack (-z), the soles up on the bench, the hands on the bar.
    return (p) => {
      pose.quaternion.copy(f.yaw).multiply(lie);
      // The model's up runs along -z here: the origin (its feet) is a body length from the head end.
      f.at(pose.origin, 0, BENCH.top + 0.11 * CLIMB_SCALE, 0.8 + 0.585);
      delete pose.pelvis;
      // Lying, the shoulders sit a little off the bar's line: arms a touch longer so both hands wrap it.
      pose.armLength = 1.15;
      const bar = BENCH.lockedBar - p * BENCH.barDrop;
      f.at(hands.left, 0.3, bar, BENCH.barZ);
      f.at(hands.right, -0.3, bar, BENCH.barZ);
      f.at(feet.left, 0.2, BENCH.top, 0.85);
      f.at(feet.right, -0.2, BENCH.top, 0.85);
      // Elbows go out and down toward the bench; knees up.
      f.dir(poles.handLeft, 0.6, -0.4, 0);
      f.dir(poles.handRight, -0.6, -0.4, 0);
      f.dir(poles.footLeft, 0.05, 1, 0);
      f.dir(poles.footRight, -0.05, 1, 0);
      f.at(pose.focus!, 0, 0.9, 0.2);
      return pose;
    };
  }
  if (kind === "squat") {
    // Standing under the bar on its back; sits down and back, leaning forward, feet planted.
    return (p) => {
      pose.quaternion.copy(f.yaw);
      f.at(pose.origin, 0, 0, 0);
      const drop = p * SQUAT.drop;
      f.at(pelvis, 0, PELVIS - drop, -0.17 * p);
      pose.lean = 0.5 * p;
      f.at(hands.left, 0.55, SQUAT.bar - drop * 0.95, -0.17);
      f.at(hands.right, -0.55, SQUAT.bar - drop * 0.95, -0.17);
      f.at(feet.left, 0.2, 0, 0);
      f.at(feet.right, -0.2, 0, 0);
      f.dir(poles.handLeft, 0.2, -1, -0.8);
      f.dir(poles.handRight, -0.2, -1, -0.8);
      f.dir(poles.footLeft, 0.1, 0.2, 1);
      f.dir(poles.footRight, -0.1, 0.2, 1);
      f.at(pose.focus!, 0, 1.15, 0);
      return pose;
    };
  }
  if (kind === "pullup") {
    // Facing the bar, hanging a little behind it, pulled up until the chin is over it: the bar passes in
    // front of the face, never behind the head. The knees bend back, feet crossed behind.
    return (rep) => {
      // The top is held a moment (the curve of a rep is a sine: its peak alone is an instant).
      const p = Math.min(1, rep * 1.35);
      pose.quaternion.copy(f.yaw);
      const hang = PULLUP.bar - ARM * 0.85 - (SHOULDERS - PELVIS);
      const pelvisY = hang + p * PULLUP.rise;
      const behind = PULLUP.behind - 0.05 * p;
      f.at(pose.origin, 0, pelvisY - PELVIS, behind);
      f.at(pelvis, 0, pelvisY, behind);
      // Leaning back a little in the hang, upright at the top.
      pose.lean = -0.15 * (1 - p);
      f.at(hands.left, 0.28, PULLUP.bar, 0);
      f.at(hands.right, -0.28, PULLUP.bar, 0);
      f.at(feet.left, 0.08, pelvisY - 0.7, behind - 0.4);
      f.at(feet.right, -0.08, pelvisY - 0.7, behind - 0.4);
      f.dir(poles.handLeft, 0.5, -0.5, -1);
      f.dir(poles.handRight, -0.5, -0.5, -1);
      f.dir(poles.footLeft, 0.1, 0.2, 1);
      f.dir(poles.footRight, -0.1, 0.2, 1);
      f.at(pose.focus!, 0, pelvisY + 0.45, 0);
      return pose;
    };
  }
  // The treadmill: running in place on the belt, at the belt's speed.
  return (_p, speed) => {
    pose.quaternion.copy(f.yaw);
    f.at(pose.origin, 0, 0.105, 0);
    delete pose.pelvis;
    delete pose.hands;
    delete pose.feet;
    pose.lean = undefined;
    pose.clip = speed < 0.5 ? { name: "Idle_Loop", timeScale: 1 } : { name: speed > 6 ? "Sprint_Loop" : "Jog_Fwd_Loop", timeScale: Math.max(0.4, speed / ((speed > 6 ? 5.2 : 2.8) * CLIMB_SCALE)) };
    f.at(pose.focus!, 0, 1.15, 0);
    return pose;
  };
}
