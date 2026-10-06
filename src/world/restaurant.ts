/**
 * The burger joint (M6), pure layout: a walk-in restaurant by the road before Cenareo City.
 * Everything is in the building's own frame (x across, +Z toward its back; the door is in the
 * -Z face, which looks at the road), as solid boxes [x, y, z, width, height, depth].
 *
 * Inside: a counter across the back with two tills (McDonald's colors on the left, Burger
 * King's on the right), the kitchen behind it, tables and benches in front, a bin by the door.
 * Ordering a burger meal at a till is the vote (games/restaurant).
 */
export type LocalBox = [number, number, number, number, number, number];

export const RESTAURANT_SIZE: [number, number, number] = [15, 4.4, 11];
export const WALL = 0.4;
export const DOOR_WIDTH = 3.2;
/** The door's center, across the front (off the middle: the road's sign stands in front of the middle). */
export const DOOR_X = 4.2;

/** The counter along the back wall (customers stand on its front, z = COUNTER_Z - depth/2 - 0.9). */
export const COUNTER_Z = 3.4;
export const COUNTER_DEPTH = 1.2;
export const COUNTER_HEIGHT = 1.1;
/** A till's z: on the counter's top, toward the customer. */
export const COUNTER_TILL_Z = COUNTER_Z - 0.1;

/** Each till: where it stands on the counter, where you stand to use it, where your tray appears. */
export const TILLS: { id: string; x: number; stand: [number, number]; tray: [number, number]; /** Which burger's side it is (an index into the side job's vote). */ side: number }[] = [
  { id: "burger-joint-till-1", x: -4.2, stand: [-4.2, 2.0], tray: [-2.9, COUNTER_Z - 0.1], side: 0 },
  { id: "burger-joint-till-2", x: 0.4, stand: [0.4, 2.0], tray: [1.7, COUNTER_Z - 0.1], side: 1 },
];

/** Booth tables: a table with a bench each side, in the front left of the room. */
export const TABLES: [number, number][] = [
  [-5.4, -3.6],
  [-2.2, -3.6],
  [1.0, -3.6],
  [-5.4, -0.6],
  [-2.2, -0.6],
];
/** Where you set a tray down to eat: stand in the gap beside a booth table (the tray lands on that table). */
export const SEATS: { id: string; stand: [number, number]; table: [number, number] }[] = [
  { id: "burger-joint-seat-1", stand: [-3.8, -3.6], table: [-2.2, -3.6] },
  { id: "burger-joint-seat-2", stand: [-0.6, -3.6], table: [1.0, -3.6] },
  { id: "burger-joint-seat-3", stand: [-3.8, -0.6], table: [-2.2, -0.6] },
  { id: "burger-joint-seat-4", stand: [-6.2, 1.0], table: [-5.4, -0.6] },
];
/** Where you stand to throw a tray away, and its toy's id. */
export const BIN_STAND: { id: string; at: [number, number] } = { id: "burger-joint-bin", at: [6.5, -0.5] };
export const TABLE_SOLID: LocalBox = [0, 0.4, 0, 1.4, 0.8, 2.2];
export const BIN_AT: [number, number] = [6.5, -1.6];
export const BIN_SOLID: LocalBox = [0, 0.5, 0, 0.7, 1, 0.7];
/** A tall table with a stool each side, by the right wall (1 across, 1.6 along Z). */
export const TALL_TABLE_AT: [number, number] = [6.5, -3.6];

/** The walls (a door gap in the front), the counter and the tables' solids, in the building's frame. */
export function restaurantLocalBoxes(): LocalBox[] {
  const [w, h, d] = RESTAURANT_SIZE;
  const [left, right] = [-w / 2 + WALL, w / 2 - WALL];
  const gapL = DOOR_X - DOOR_WIDTH / 2;
  const gapR = DOOR_X + DOOR_WIDTH / 2;
  return [
    [0, h / 2, d / 2 - WALL / 2, w - 2 * WALL, h, WALL], // back
    [-w / 2 + WALL / 2, h / 2, 0, WALL, h, d], // left
    [w / 2 - WALL / 2, h / 2, 0, WALL, h, d], // right
    [(-w / 2 + gapL) / 2 + WALL / 2, h / 2, -d / 2 + WALL / 2, gapL + w / 2 - WALL, h, WALL], // front, left of the door
    [(gapR + w / 2) / 2 - WALL / 2, h / 2, -d / 2 + WALL / 2, w / 2 - gapR - WALL, h, WALL], // front, right of the door
    // The counter spans the whole room: the kitchen behind it is staff only.
    [(left + right) / 2, COUNTER_HEIGHT / 2, COUNTER_Z, right - left, COUNTER_HEIGHT, COUNTER_DEPTH],
    ...TABLES.map(([x, z]): LocalBox => [x + TABLE_SOLID[0], TABLE_SOLID[1], z + TABLE_SOLID[2], TABLE_SOLID[3], TABLE_SOLID[4], TABLE_SOLID[5]]),
    [BIN_AT[0], BIN_SOLID[1], BIN_AT[1], BIN_SOLID[3], BIN_SOLID[4], BIN_SOLID[5]],
    [TALL_TABLE_AT[0], 0.55, TALL_TABLE_AT[1], 1, 1.1, 1.6],
  ];
}

/** Where a point in the building's frame lands in the world (the same convention as worldPlan's offsetBy). */
export function restaurantToWorld(center: [number, number, number], yaw: number, x: number, z: number): [number, number, number] {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  return [center[0] + x * c + z * s, 0, center[2] - x * s + z * c];
}
