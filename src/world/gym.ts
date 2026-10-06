/**
 * The gym building (M6), pure layout: a walk-in hall outside the ring road behind the
 * workshop, with benches, pull-up towers, treadmills and dumbbells. Everything is in the
 * building's own frame (x across, +Z toward its back; the door is in the -Z face, which
 * looks at the road), as solid boxes [x, y, z, width, height, depth].
 */
export type GymStationKind = "bench" | "pullup" | "squat" | "treadmill";
export type LocalBox = [number, number, number, number, number, number];

export const GYM_SIZE: [number, number, number] = [20, 4.6, 14];
export const WALL = 0.4;
export const DOOR_WIDTH = 3.2;

/** The stations you can use (E), each with its own button spot (where you stand) in the building's frame. */
export const GYM_STATIONS: { id: string; kind: GymStationKind; at: [number, number]; stand: [number, number] }[] = [
  { id: "gym", kind: "bench", at: [-7, 4.2], stand: [-7, 2.6] },
  { id: "gym-bench-2", kind: "bench", at: [-3, 4.2], stand: [-3, 2.6] },
  { id: "gym-bench-3", kind: "bench", at: [1, 4.2], stand: [1, 2.6] },
  { id: "gym-pullup-1", kind: "pullup", at: [5.6, 5], stand: [5.6, 3.9] },
  { id: "gym-pullup-2", kind: "pullup", at: [8.4, 5], stand: [8.4, 3.9] },
  // Squat racks by the door, treadmills side by side (their belts run along Z, you face the back wall).
  { id: "gym-squat-1", kind: "squat", at: [3.6, -2.5], stand: [3.6, -4.2] },
  { id: "gym-squat-2", kind: "squat", at: [6.4, -2.5], stand: [6.4, -4.2] },
  { id: "gym-treadmill-1", kind: "treadmill", at: [-8.2, -3.6], stand: [-8.2, -3.9] },
  { id: "gym-treadmill-2", kind: "treadmill", at: [-6, -3.6], stand: [-6, -3.9] },
  { id: "gym-treadmill-3", kind: "treadmill", at: [-3.8, -3.6], stand: [-3.8, -3.9] },
];
/** A squat rack's footprint, and a treadmill's console (its belt is a flat strip you stand on, 2 m long). */
export const SQUAT_SOLID: LocalBox = [0, 1.1, 0, 2.2, 2.2, 1.6];
export const TREADMILL_CONSOLE: LocalBox = [0, 0.65, 1.0, 1, 1.3, 0.35];
export const TREADMILL_LENGTH = 2;
/** A bench (turned half a round: its rack to the back wall, its foot to the room) is this big (the lifter lies along Z, the bar across X) and a tower's two posts this far apart. */
export const BENCH_SOLID: LocalBox = [0, 0.45, -0.2, 2.2, 0.9, 1.5];
export const TOWER_POSTS = [-0.5, 0.5];
export const TOWER_HEIGHT = 2.7;
/** Equipment you only look at: the dumbbell rack on the right wall. */
export const GYM_DECOR: { kind: "dumbbells"; at: [number, number]; yaw: number; solid: LocalBox }[] = [
  { kind: "dumbbells", at: [9.2, -3], yaw: -Math.PI / 2, solid: [0, 0.6, 0, 3.2, 1.2, 0.7] },
];

/** The walls (a door gap in the front), then the stations' and equipment's solids, in the building's frame. */
export function gymLocalBoxes(): LocalBox[] {
  const [w, h, d] = GYM_SIZE;
  const side = (w - DOOR_WIDTH) / 2;
  const boxes: LocalBox[] = [
    [0, h / 2, d / 2 - WALL / 2, w - 2 * WALL, h, WALL], // back
    [-w / 2 + WALL / 2, h / 2, 0, WALL, h, d], // left
    [w / 2 - WALL / 2, h / 2, 0, WALL, h, d], // right
    [-(DOOR_WIDTH / 2 + side / 2) + WALL / 2, h / 2, -d / 2 + WALL / 2, side - WALL, h, WALL], // front, left of the door
    [DOOR_WIDTH / 2 + side / 2 - WALL / 2, h / 2, -d / 2 + WALL / 2, side - WALL, h, WALL], // front, right of the door
  ];
  for (const s of GYM_STATIONS) {
    if (s.kind === "bench") boxes.push([s.at[0] + BENCH_SOLID[0], BENCH_SOLID[1], s.at[1] + BENCH_SOLID[2], BENCH_SOLID[3], BENCH_SOLID[4], BENCH_SOLID[5]]);
    else if (s.kind === "squat") boxes.push([s.at[0] + SQUAT_SOLID[0], SQUAT_SOLID[1], s.at[1], SQUAT_SOLID[3], SQUAT_SOLID[4], SQUAT_SOLID[5]]);
    else if (s.kind === "treadmill") boxes.push([s.at[0], TREADMILL_CONSOLE[1], s.at[1] + TREADMILL_CONSOLE[2], TREADMILL_CONSOLE[3], TREADMILL_CONSOLE[4], TREADMILL_CONSOLE[5]]);
    else for (const px of TOWER_POSTS) boxes.push([s.at[0] + px, TOWER_HEIGHT / 2, s.at[1], 0.2, TOWER_HEIGHT, 0.2]);
  }
  for (const e of GYM_DECOR) {
    const [x, y, z, bw, bh, bd] = e.solid;
    const [c, s] = [Math.cos(e.yaw), Math.sin(e.yaw)];
    // The box turns with the piece: swap its footprint on a quarter turn.
    const quarter = Math.abs(Math.sin(e.yaw)) > 0.5;
    boxes.push([e.at[0] + x * c + z * s, y, e.at[1] - x * s + z * c, quarter ? bd : bw, bh, quarter ? bw : bd]);
  }
  return boxes;
}

/** Where a point in the building's frame lands in the world (the same convention as worldPlan's offsetBy). */
export function gymToWorld(center: [number, number, number], yaw: number, x: number, z: number): [number, number, number] {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  return [center[0] + x * c + z * s, 0, center[2] - x * s + z * c];
}
