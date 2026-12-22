import { Vector3, type MeshStandardMaterial, type Object3D } from "three";
import type { EcctrlHandle } from "ecctrl";
import type { EcctrlVehicleHandle } from "ecctrl/vehicle";
import type { ResumePoint } from "./resumePoint";
import type { AvatarPose } from "../world/avatarPose";
import type { RockRay } from "../controllers/climbPose";
import type { ClimbState, Route } from "../games/climb/logic";
import type { Spot } from "../games/fight/targets";
import type { Weapon } from "../games/fight/arsenal";

/** A swing or a shot of yours landing on something (games/armed). */
export type Hit = { kind: "melee" | "shot"; weapon: Weapon; damage: number; knockback: number; heavy: boolean; from: [number, number]; dir: [number, number] };
/** Something your weapons can hit out in the world: a toy puts up its spots and takes the hits. */
export type HitTarget = {
  spots(): Spot[];
  /** Spot `i` takes `hit`: a sound event ("hit", "down") or null. */
  hit(i: number, hit: Hit): string | null;
  /** A swing landing on the ground at `point` (the life floor paints or clears cells). */
  ground?(point: [number, number], hit: Hit): string | null;
};

/**
 * Per-frame shared state that must NOT go through React (it changes every frame).
 * Controllers write here; the camera, proximity checks and the test hook read it.
 */
export const bodies = {
  /** Where the camera looks: the walker, the car, or the climber, depending on mode. */
  focus: new Vector3(),
  /** Center of the area the sun's shadow map covers (follows focus; E2E checks it). */
  shadowCenter: new Vector3(),
  /**
   * Walking heading (yaw, radians; 0 = facing -Z, into the screen at spawn). A/D turn it,
   * W/S move along it, and the camera sits behind it, like the car (tank controls).
   * Kept across walker remounts so stepping out of the car keeps your bearing.
   */
  walkYaw: 0,
  walker: null as EcctrlHandle | null,
  /**
   * The avatar's hand-holding rig, set by world/Avatar while it's mounted: the bones props
   * attach to (hands, shoulders), so a pistol or the gauntlet follows the real arm.
   */
  rig: null as null | { hand: Record<"left" | "right", Object3D>; shoulder: Record<"left" | "right", Object3D>; stones: MeshStandardMaterial[] },
  /** The climber's level ray into the rock (test hook), while climbing. */
  climbRock: null as RockRay | null,
  /** What the avatar is asked to do right now beyond walking (a lift, a hang, a vault), or null. See world/avatarPose. */
  pose: null as AvatarPose | null,
  /**
   * Where a side's arm should point (a unit vector in the props' frame, -Z ahead), or null to
   * leave it to the animation. Whatever holds something out in front of you sets it while it's held.
   */
  armAim: { left: null, right: null } as Record<"left" | "right", Vector3 | null>,
  /**
   * A fight in progress (Docs/designs/fight-system.md), set by the fight's view while you're in it.
   * The walker locks on (W/S toward/away from `target`, A/D strafe round it) and obeys `forced`
   * (a roll, stepping into a hit) and `moveScale`; the avatar shows `clip`; the camera frames both.
   */
  fight: null as null | {
    target: Vector3;
    forced: [number, number] | null;
    moveScale: number;
    /** A clip and how far through it (0..1), or looping when `progress` is absent; null: normal locomotion. */
    clip: { clip: string; progress?: number } | null;
    /** Rolling: how far the body turns from its facing into the roll (radians about +Y). */
    turn?: number;
  },
  car: null as EcctrlVehicleHandle | null,
  /** Set by the climber while mounted: moves toward a direction (keyboard) or grabs a hold (tap). */
  climb: null as null | { move: (dir: { x: number; y: number }) => void; route: Route; state: () => ClimbState },
  /** Where the climber's body is on the current route (x sideways, y height): drives the camera. */
  climbAt: { x: 0, y: 0 },
  /** Draw calls of the previous frame (E2E budget check). */
  drawCalls: 0,
  /** The three.js scene (test hook only: draw-call breakdowns). */
  scene: null as unknown,
  /** The snake while it's out (M3): drops an apple at a world point. */
  snake: null as { drop: (x: number, z: number) => void } | null,
  /**
   * What the gauntlet's snap reaches (a secret): every live toy registers a callback that
   * halves itself (the barrier fight, the snake, the life grid) and returns what it took.
   */
  snapTargets: new Set<() => number>(),
  /** What your weapons hit out in the world (games/armed): every live toy that can be hit registers itself. */
  targets: new Set<HitTarget>(),
  /** Test hook: skips the rift's run ahead to its duel (set by the rift while it's near); `calm`: Kairo's AI off. */
  riftSkip: null as null | ((calm: boolean) => void),
  /** You're rolling through your i-frames right now (games/armed): what would hit you misses. */
  dodging: false,
  /** When a game that runs its own fight (the rift's duel) last fired the pistols (performance.now ms): the arms come up. */
  shotAt: -1e9,
  /** The pistols are in your hands (world/Pistols): the avatar shows its own, on the hand bones. */
  pistols: null as null | { left: boolean; right: boolean },
  /** Live state of the M3 toys, by id (for the test hook): the life grid's generation... */
  toyStates: {} as Record<string, Record<string, number>>,
  /** The DOOH slide atlas once drawn (render/slides.ts), for the test hook. */
  screenAtlas: null as HTMLCanvasElement | null,
  /**
   * Where to continue after a reload (5A/6A), read once at startup in main.tsx, outside React.
   * The walker peeks at it while rendering and clears it once mounted.
   */
  pendingResume: null as ResumePoint | null,
  /** Set to ask the car to re-park itself on its next frame (R key, guard rails). */
  carResetRequested: false,
};
