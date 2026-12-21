import { bodies } from "./bodies";
import type { ModeEvent } from "./modeMachine";
import { useGame } from "./store";
import { solveDirections } from "../games/climb/logic";
import { CAR_PARK } from "../world/layout";
import { pitchById } from "../world/pitches";
import { versionCheck } from "../ui/UpdateToast";
import { PLAN, exhibitById } from "../world/plan";
import { PARKOUR_DIR } from "../world/worldPlan";
import { CLIMB_VIEW, WALK } from "../world/FollowCamera";
import { parkourSpeed } from "../controllers/parkour";
import { Quaternion, Vector3 } from "three";

/**
 * ?test=1 exposes a tiny API so Playwright can assert on game state instead of pixels,
 * and teleport instead of walking (eng review 13A). Never enabled otherwise.
 */
export function installTestHook() {
  if (!new URLSearchParams(location.search).has("test")) return;
  Object.assign(window, {
    __game: {
      mode: () => useGame.getState().mode,
      nearby: () => useGame.getState().nearby,
      focus: () => bodies.focus.toArray(),
      carPosition: () => bodies.car?.currPos.toArray() ?? null,
      dispatch: (event: ModeEvent) => useGame.getState().dispatch(event),
      teleport(x: number, y: number, z: number) {
        bodies.walker?.body.setTranslation({ x, y, z }, true);
        bodies.walker?.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      },
      climb: (dx: number, dy: number) => bodies.climb?.move({ x: dx, y: dy }),
      /** Next keyboard direction on the shortest path to the top (plays a route like a person would). */
      climbHint: () => {
        const c = bodies.climb;
        return c ? (solveDirections(c.route, c.state())?.[0] ?? null) : null;
      },
      drawCalls: () => bodies.drawCalls,
      /** The drawn slide atlas as a PNG data URL (null until the fonts load and it's drawn). */
      screenAtlas: () => bodies.screenAtlas?.toDataURL("image/png") ?? null,
      scene: () => bodies.scene,
      wallBase: () => pitchById.get("wall")!.base,
      pitchBase: (id: string) => pitchById.get(id)?.base ?? null,
      pitchTop: (id: string) => pitchById.get(id)?.top ?? null,
      carPark: () => CAR_PARK.position,
      exhibit: (id: string) => exhibitById.get(id)?.position ?? null,
      exhibitApproach: (id: string) => exhibitById.get(id)?.approach ?? null,
      walkYaw: () => bodies.walkYaw,
      /** An M3 toy: whether it's switched on, and its live state (e.g. the life grid's generation). */
      toy: (id: string) => ({ on: Boolean(useGame.getState().toys[id]), ...(bodies.toyStates[id] ?? {}) }),
      toyButton: (id: string) => PLAN.toys.find((t) => t.id === id)?.button ?? null,
      /** The set piece or building a toy belongs to: where to look from its button. */
      toyCenter: (id: string) => PLAN.toys.find((t) => t.id === id)?.building?.box.center ?? null,
      /** The barrier fight's HUD state (null when there's no fight or banner), and this visit's wins. */
      fight: () => useGame.getState().fight,
      fightWins: () => useGame.getState().fightWins,
      /** Skips a running rift ahead to the duel (its 20 s of dodging done); `calm`: Kairo stands and takes it. */
      riftSkip: (calm = false) => bodies.riftSkip?.(calm),
      /** Skips ahead through the barrier's rounds (the herd doubles with each win). */
      setFightWins: (wins: number) => useGame.setState({ fightWins: wins }),
      /** The gauntlet's HUD state while worn (null otherwise). */
      gauntlet: () => useGame.getState().gauntlet,
      /** Runs the new-version check now (5A); resolves true when a newer deploy was found. */
      checkVersion: () => versionCheck.run(),
      /** Moves the walking chase camera (close-ups for screenshots). */
      setWalkCamera: (back: number, up: number, lookAhead = 0, lookY = 1, side = 0) => Object.assign(WALK, { back, up, lookAhead, lookY, side }),
      /** Makes every frame advance a parkour move by exactly this many seconds (null: real time), to look at their poses. */
      slowParkour: (step: number | null) => (parkourSpeed.step = step),
      /** Moves the climbing camera (out from the rock, to the side; m): a profile view of the climber. */
      setClimbCamera: (out: number, right: number) => Object.assign(CLIMB_VIEW, { out, right }),
      /** A level ray into the rock (from a point, along dx, dz): how far to it, or null. */
      rockRay: (x: number, y: number, z: number, dx: number, dz: number, max: number) => bodies.climbRock?.(x, y, z, dx, dz, max) ?? null,
      /** The two holds the climber has (indices), while climbing. */
      climbState: () => {
        const st = bodies.climb?.state();
        return st ? { left: st.left, right: st.right } : null;
      },
      /** Holds the avatar in a clip at a time (scrubbing, for looking at animations); null releases it. */
      setClip: (clip: { name: string; time: number; at: [number, number, number]; yaw: number } | null) => {
        bodies.pose = clip
          ? { origin: new Vector3(...clip.at), quaternion: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), clip.yaw), clip: { name: clip.name, timeScale: 0, time: clip.time }, focus: new Vector3(clip.at[0], clip.at[1] + 0.8, clip.at[2]), lock: true }
          : null;
      },
      /** Faces the walker a heading (radians, 0 = north), so tests don't steer by keyboard timing. */
      setWalkYaw: (yaw: number) => {
        bodies.walkYaw = yaw;
      },
      /** Horizontal speed (m/s) of the walker's physics body: unaffected by frame stalls. */
      walkerSpeed: () => {
        const v = bodies.walker?.currLinVel;
        return v ? Math.hypot(v.x, v.z) : null;
      },
      shadowCenter: () => bodies.shadowCenter.toArray(),
      /** The parkour course's direction (x, z unit vector), to teleport along it. */
      parkourDir: () => PARKOUR_DIR,
      carUp: () => bodies.car?.bodyYAxis.y ?? null,
      bodies,
    },
  });
}
