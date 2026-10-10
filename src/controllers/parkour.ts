import { Quaternion, Vector3 } from "three";
import type { useRapier } from "@react-three/rapier";
import type { EcctrlHandle } from "ecctrl";
import { bodies } from "../core/bodies";
import type { AvatarPose } from "../world/avatarPose";
import { CLIMB_SCALE } from "./climbPose";
import {
  CENTER_ABOVE_FEET,
  MANTLE_MAX,
  REACH,
  THIN,
  chooseMove,
  hipsHeight,
  mantleAt,
  mantleDuration,
  vaultDuration,
  vaultFeet,
  vaultLength,
  type Obstacle,
} from "../games/parkour/moves";

/**
 * Parkour for the walker, anywhere in the world: a vault over low obstacles, a climb onto
 * ledges, a wall jump. The rules of which move fits an obstacle are games/parkour/moves.ts
 * (pure); this probes the physics world for the obstacle's numbers, then plays the move: the
 * body is carried along the move's path (collisions off, so it can hang against a wall) while
 * the avatar's hands and feet are posed on the obstacle's edge (bodies.pose).
 */

type Physics = ReturnType<typeof useRapier>;
type Rapier = Physics["rapier"];
type World = Physics["world"];
const UP = new Vector3(0, 1, 0);

type Move =
  | { kind: "vault"; t: number; dur: number; o: Obstacle; start: Vector3; dir: Vector3 }
  | { kind: "mantle"; t: number; dur: number; o: Obstacle; start: Vector3; dir: Vector3 }
  | { kind: "kick"; t: number; dur: number; normal: Vector3; start: Vector3; dir: Vector3 };

const KICK_TIME = 0.16;
const KICK_PUSH = 5;
const KICK_LIFT = 6.2;
/** Wall jumps allowed before touching the ground again. */
const WALL_JUMPS = 2;
/** Running speed carried out of a vault. */
const VAULT_EXIT = 6;

/** Test-only: when set, each frame advances a move by exactly this many seconds, so screenshots (which stall frames) can catch every pose. */
export const parkourSpeed = { step: null as number | null };

/** What the walker asks: pushing forward, a jump press since the last frame (counted, so a tap shorter than a frame still counts), and its heading. */
export type Controls = { forward: boolean; jumpPressed: boolean; yaw: number };

export class Parkour {
  private move: Move | null = null;
  private airTime = 0;
  private wallJumps = 0;
  private readonly pose: AvatarPose;
  private readonly at = new Vector3();
  private readonly dir = new Vector3();
  private readonly side = new Vector3();
  private readonly hit = new Vector3();
  private readonly pelvis = new Vector3();

  constructor(
    private readonly world: World,
    private readonly rapier: Rapier,
  ) {
    this.pose = {
      origin: new Vector3(),
      quaternion: new Quaternion(),
      hands: { left: new Vector3(), right: new Vector3() },
      feet: { left: new Vector3(), right: new Vector3() },
      poles: { handLeft: new Vector3(), handRight: new Vector3(), footLeft: new Vector3(), footRight: new Vector3() },
      focus: new Vector3(),
      reachWeight: 0,
      scale: CLIMB_SCALE,
    };
  }

  /** True while a move has the body; the walker's own controls are off meanwhile. */
  get busy() {
    return this.move !== null;
  }

  /** Stops whatever's playing and gives the body back (the walker is unmounting, or something else took over). */
  release(handle: EcctrlHandle | null) {
    if (this.move && handle) this.finish(handle, false);
    if (bodies.pose === this.pose) bodies.pose = null;
    this.move = null;
  }

  private ray(handle: EcctrlHandle, o: Vector3, dx: number, dy: number, dz: number, max: number) {
    const r = this.rapier;
    return this.world.castRayAndGetNormal(new r.Ray(o, { x: dx, y: dy, z: dz }), max, true, r.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, handle.body);
  }

  /** What's ahead along `dir`, as the numbers games/parkour/moves wants; null if nothing a move could deal with. */
  private probe(handle: EcctrlHandle, dir: Vector3): Obstacle | null {
    const p = handle.currPos;
    const feet = p.y - CENTER_ABOVE_FEET;
    const o = this.hit;
    // The face: the nearest upright surface at knee and waist height.
    let face: number | null = null;
    for (const h of [0.3, 0.65]) {
      const hit = this.ray(handle, o.set(p.x, feet + h, p.z), dir.x, 0, dir.z, REACH + 0.4);
      if (hit && Math.abs(hit.normal.y) < 0.5) face = Math.min(face ?? Infinity, hit.timeOfImpact);
    }
    if (face === null) return null;
    // Its top: a ray straight down just past the face, from above the highest ledge worth climbing.
    const from = MANTLE_MAX + 0.5;
    const x = p.x + dir.x * (face + 0.12);
    const z = p.z + dir.z * (face + 0.12);
    const down = this.ray(handle, o.set(x, feet + from, z), 0, -1, 0, from + 0.2);
    if (!down) return null;
    // Starting inside it: too tall to be a ledge.
    if (down.timeOfImpact < 1e-3) return { face, top: Infinity, depth: Infinity, clear: false, landing: null };
    if (down.normal.y < 0.7) return null;
    const topY = feet + from - down.timeOfImpact;
    const top = topY - feet;
    // How far the top runs before it drops away, and the ground beyond.
    let depth = Infinity;
    let landing: number | null = null;
    for (let d = 0.25; d <= THIN + 0.5; d += 0.25) {
      const step = this.ray(handle, o.set(x + dir.x * d, topY + 0.5, z + dir.z * d), 0, -1, 0, 4);
      if (!step || step.timeOfImpact > 0.65) {
        depth = d + 0.12;
        landing = step ? topY + 0.5 - step.timeOfImpact - feet : null;
        break;
      }
    }
    // A drop with no ground in reach isn't a vault: it's the platform's far edge.
    if (landing === null) depth = Infinity;
    const ceiling = this.ray(handle, o.set(x, topY + 0.05, z), 0, 1, 0, 1.4);
    return { face, top, depth, clear: !ceiling, landing };
  }

  /** A wall straight ahead at chest height: its outward normal (horizontal), or null. */
  private wall(handle: EcctrlHandle, dir: Vector3): Vector3 | null {
    const p = handle.currPos;
    const hit = this.ray(handle, this.hit.set(p.x, p.y, p.z), dir.x, 0, dir.z, 0.75);
    if (!hit || Math.abs(hit.normal.y) > 0.3) return null;
    return new Vector3(hit.normal.x, 0, hit.normal.z).normalize();
  }

  /**
   * Called every frame by the walker, with the body's handle. Returns true when a move is
   * playing: the walker leaves the body alone.
   */
  update(handle: EcctrlHandle, dt: number, c: Controls): boolean {
    const jumpPressed = c.jumpPressed;
    if (this.move) {
      this.advance(handle, parkourSpeed.step ?? Math.min(dt, 0.05));
      return true;
    }
    if (handle.isOnGround) {
      this.airTime = 0;
      this.wallJumps = 0;
    } else this.airTime += dt;

    this.dir.set(-Math.sin(c.yaw), 0, -Math.cos(c.yaw));
    const speed = Math.hypot(handle.currLinVel.x, handle.currLinVel.z);
    if (handle.isOnGround && (c.forward || jumpPressed)) {
      const o = this.probe(handle, this.dir);
      const kind = chooseMove(o, { grounded: true, forward: c.forward, jump: jumpPressed, speed });
      if (kind && o) {
        this.begin(handle, kind === "vault" ? { kind, t: 0, dur: vaultDuration(o), o, start: handle.currPos.clone(), dir: this.dir.clone() } : { kind, t: 0, dur: mantleDuration(o.top), o, start: handle.currPos.clone(), dir: this.dir.clone() });
        return true;
      }
    }
    // Off the ground and pushing into a wall: a jump kicks off it.
    if (!handle.isOnGround && this.airTime > 0.08 && jumpPressed && this.wallJumps < WALL_JUMPS) {
      const normal = this.wall(handle, this.dir);
      if (normal) {
        this.wallJumps++;
        this.begin(handle, { kind: "kick", t: 0, dur: KICK_TIME, normal, start: handle.currPos.clone(), dir: this.dir.clone() });
        return true;
      }
    }
    return false;
  }

  private begin(handle: EcctrlHandle, move: Move) {
    this.move = move;
    // Collisions off: the body is carried along the move's path, through the wall it hangs against.
    handle.body.setEnabled(false);
    handle.body.setLinvel({ x: 0, y: 0, z: 0 }, false);
    bodies.pose = this.pose;
    this.pose.quaternion.setFromAxisAngle(UP, Math.atan2(move.dir.x, move.dir.z));
  }

  private advance(handle: EcctrlHandle, dt: number) {
    const m = this.move!;
    m.t += dt;
    const done = m.t >= m.dur;
    const t = Math.min(m.t, m.dur);
    const dir = m.dir;
    this.side.set(dir.z, 0, -dir.x); // to the walker's left (the model's +X, turned to face along dir)
    const feet0 = m.start.y - CENTER_ABOVE_FEET;
    const at = this.at;
    const pose = this.pose;
    pose.lean = 0;
    pose.reachWeight = 0;

    if (m.kind === "vault") {
      const s = vaultLength(m.o) * (t / m.dur);
      at.set(m.start.x + dir.x * s, feet0 + vaultFeet(m.o, s) + CENTER_ABOVE_FEET, m.start.z + dir.z * s);
      // Hands plant on the top as the body passes over it; the hips drop low over it and both legs swing
      // out to one side, behind, with the torso only a little forward (a speed vault).
      const near = m.o.face - 0.3;
      const far = m.o.face + m.o.depth + 0.3;
      const k = Math.min(1, Math.max(0, (s - (near - 0.25)) / 0.3)) * Math.min(1, Math.max(0, (far - s) / 0.35));
      const topY = feet0 + m.o.top;
      const edge = m.o.face + Math.min(0.25, m.o.depth / 2);
      this.place(pose.hands!.left!, m, edge, 0.22, topY);
      this.place(pose.hands!.right!, m, edge, -0.22, topY);
      this.place(pose.feet!.left!, m, s - 0.43, -0.7, topY + 0.4);
      this.place(pose.feet!.right!, m, s - 0.5, -0.65, topY + 0.23);
      pose.reachWeight = k;
      pose.lean = 0.3 * k;
      pose.pelvis = this.pelvis.set(at.x, at.y - CENTER_ABOVE_FEET + 0.98 + (topY + 0.58 - (at.y - CENTER_ABOVE_FEET + 0.98)) * k, at.z);
      // The knees bend out to the side the legs swing to, and up.
      this.poles(m, dir, 0, 0);
      pose.poles!.footLeft!.set(-this.side.x, 0.6, -this.side.z);
      pose.poles!.footRight!.set(-this.side.x, 0.6, -this.side.z);
    } else if (m.kind === "mantle") {
      const a = mantleAt(m.o.top, m.o.face, t);
      at.set(m.start.x + dir.x * (m.o.face + a.along), feet0 + CENTER_ABOVE_FEET + a.rise, m.start.z + dir.z * (m.o.face + a.along));
      const edgeTop = feet0 + m.o.top;
      // The hands take the edge, and let go once the hips are over it; the feet scrabble on the wall until then.
      this.place(pose.hands!.left!, m, m.o.face + 0.1, 0.25, edgeTop);
      this.place(pose.hands!.right!, m, m.o.face + 0.1, -0.25, edgeTop);
      const footY = at.y - CENTER_ABOVE_FEET;
      this.place(pose.feet!.left!, m, m.o.face - 0.03, 0.15, Math.min(edgeTop - 0.7, footY + 0.15));
      this.place(pose.feet!.right!, m, m.o.face - 0.03, -0.15, Math.min(edgeTop - 1.2, footY + 0.55));
      const grabbing = Math.min(1, a.progress / 0.2);
      const letGo = Math.min(1, Math.max(0, (hipsHeight(a.rise) - (m.o.top + 0.1)) / 0.3));
      pose.reachWeight = grabbing * (1 - letGo);
      pose.lean = a.beat === "pull" ? 0.35 : 0.15 * (1 - letGo);
      pose.pelvis = undefined;
      this.poles(m, dir, 0.8, 0);
    } else {
      // Kick: the feet and hands on the wall for a beat, then off it.
      at.copy(m.start);
      this.place(pose.hands!.left!, m, 0.5, 0.25, m.start.y + 0.3, m.normal);
      this.place(pose.hands!.right!, m, 0.5, -0.25, m.start.y + 0.3, m.normal);
      this.place(pose.feet!.left!, m, 0.5, 0.15, m.start.y - 0.5, m.normal);
      this.place(pose.feet!.right!, m, 0.5, -0.15, m.start.y - 0.8, m.normal);
      pose.reachWeight = 1;
      pose.lean = 0.2;
      pose.pelvis = undefined;
      this.poles(m, dir, 0.8, 0);
    }

    pose.origin.set(at.x, at.y - CENTER_ABOVE_FEET, at.z);
    pose.focus!.copy(at);
    handle.body.setTranslation({ x: at.x, y: at.y, z: at.z }, true);
    handle.body.setLinvel({ x: 0, y: 0, z: 0 }, false);
    bodies.focus.copy(at);
    if (done) this.finish(handle, true);
  }

  /** Elbows out to the sides and back, knees forward along the heading by `knees`: directions, not points. */
  private poles(_m: Move, dir: Vector3, knees: number, _unused: number) {
    const p = this.pose.poles!;
    const side = this.side;
    p.handLeft!.set(side.x * 0.5 - dir.x * 0.6, -0.8, side.z * 0.5 - dir.z * 0.6);
    p.handRight!.set(-side.x * 0.5 - dir.x * 0.6, -0.8, -side.z * 0.5 - dir.z * 0.6);
    p.footLeft!.set(dir.x * knees + side.x * 0.3, 0.1, dir.z * knees + side.z * 0.3);
    p.footRight!.set(dir.x * knees - side.x * 0.3, 0.1, dir.z * knees - side.z * 0.3);
  }

  /** A world point `along` the move's heading from where it started and `left` of it, at height `y`; or off a wall by its normal. */
  private place(out: Vector3, m: Move, along: number, left: number, y: number, normal?: Vector3) {
    if (normal) return out.set(m.start.x - normal.x * 0.4 + this.side.x * left, y, m.start.z - normal.z * 0.4 + this.side.z * left);
    return out.set(m.start.x + m.dir.x * along + this.side.x * left, y, m.start.z + m.dir.z * along + this.side.z * left);
  }

  /** Back to physics: where the move ended, with the speed it should leave with. */
  private finish(handle: EcctrlHandle, complete: boolean) {
    const m = this.move!;
    this.move = null;
    handle.body.setEnabled(true);
    handle.body.setTranslation({ x: this.at.x, y: this.at.y, z: this.at.z }, true);
    if (m.kind === "vault") handle.body.setLinvel({ x: m.dir.x * VAULT_EXIT, y: 0, z: m.dir.z * VAULT_EXIT }, true);
    else if (m.kind === "kick" && complete) {
      // Off the wall, turned away from it so W carries you on.
      handle.body.setLinvel({ x: m.normal.x * KICK_PUSH, y: KICK_LIFT, z: m.normal.z * KICK_PUSH }, true);
      bodies.walkYaw = Math.atan2(-m.normal.x, -m.normal.z);
    } else handle.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    if (bodies.pose === this.pose) bodies.pose = null;
  }
}
