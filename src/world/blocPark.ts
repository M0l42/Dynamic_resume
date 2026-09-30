import type { GripConfig } from "../games/climb/grip";
import type { Localized } from "../content/schema";
import type { Boulder } from "./boulders";
import { BLOC_THETAS_DEG, SHELF_Y, shelfWidth, surfacePoint } from "./mountain";
import { shelfPoint } from "./arena";
import { VALLEY_CENTER } from "./valley";
import type { Hold, Route } from "../games/climb/logic";

/**
 * The bloc park (M5): seven boulders graded on Nathan's gym scale, N1 to N7, spread round
 * the mountain's shelf (up the bouldering wall; Nathan's idea), each near the cliff edge,
 * its face to the mountain: you climb with the valley behind the boulder. Each grade is taller, steeper (slab →
 * vertical → overhang) and longer (more traverses), and pumps harder (see
 * games/climb/grip). Nathan's own story rides on each: he climbs N4s, sent his first N5 on
 * 2026-09-28, and N6–N7 are his next projects. Pure (no three.js).
 */

export type Grade = {
  /** "N1".."N7". */
  name: string;
  /** Circuit color of its holds (gym-style tape). */
  color: string;
  grip: GripConfig;
  /** Every how many holds (after the start) there's a jug to rest on; 0: none needed. */
  jugEvery: number;
  /** Where Nathan is with this grade. */
  nathan: Localized;
};

const DEG = Math.PI / 180;
/** Boulders are this deep; they stand this far in from the shelf's cliff edge (to their back). */
const DEPTH = 3.2;
const EDGE_MARGIN = 1.3;

/** A problem's moves from the start holds: Up, or sideways (Left/Right) at the same height. */
type Move = "U" | "L" | "R";
type Spec = Omit<Grade, "name" | "nathan"> & { lean: number; moves: Move[]; status: "climbs" | "sent" | "project" };

// Nathan's gym's old circuit colors, easiest to hardest (before it switched to N grades):
// yellow, green, blue, red, white, orange, purple. Longer chains, more sideways moves, steeper
// faces, more pump. Traverses are at least two holds (so you can't reach past one), and a
// turn back comes after two Up moves (so the chain never folds within reach of itself).
const SPECS: Spec[] = [
  { color: "#F2C230", grip: { drain: 0, perMove: 0, rest: 0 }, jugEvery: 0, lean: 25, moves: ["U", "U", "U"], status: "climbs" },
  { color: "#3FB950", grip: { drain: 0.03, perMove: 0.01, rest: 0.25 }, jugEvery: 0, lean: 16, moves: ["U", "R", "R", "U", "U"], status: "climbs" },
  { color: "#3B82F6", grip: { drain: 0.06, perMove: 0.015, rest: 0.25 }, jugEvery: 0, lean: 6, moves: ["U", "L", "L", "U", "U", "R", "R", "U"], status: "climbs" },
  { color: "#E5392F", grip: { drain: 0.08, perMove: 0.02, rest: 0.25 }, jugEvery: 0, lean: 0, moves: ["U", "R", "R", "U", "U", "L", "L", "U", "U"], status: "climbs" },
  { color: "#F4F2EC", grip: { drain: 0.11, perMove: 0.02, rest: 0.25 }, jugEvery: 0, lean: -8, moves: ["U", "L", "L", "L", "U", "U", "R", "R", "U", "U"], status: "sent" },
  { color: "#F97316", grip: { drain: 0.17, perMove: 0.03, rest: 0.35 }, jugEvery: 7, lean: -16, moves: ["U", "R", "R", "U", "U", "L", "L", "L", "U", "U", "R", "R", "U"], status: "project" },
  { color: "#A855F7", grip: { drain: 0.19, perMove: 0.035, rest: 0.35 }, jugEvery: 6, lean: -24, moves: ["U", "L", "L", "U", "U", "R", "R", "R", "U", "U", "L", "L", "L", "U", "U"], status: "project" },
];

const STEP = 0.9;
const START_Y = 0.9;
/** Held in order (`sequence`), so reach only has to cover the next hold: ~1.4 m at most. */
const REACH = 2;
const TRAVERSE_DROP = 0.5;

/** The chain of holds a problem's moves lay out, from two start holds side by side. */
export function problemRoute(moves: Move[]): Route {
  const holds: Hold[] = [
    { x: -0.3, y: START_Y },
    { x: 0.3, y: START_Y },
  ];
  let x = 0;
  let y = START_Y;
  let across = false;
  moves.forEach((m, i) => {
    if (m === "U") {
      y += STEP;
      across = false;
      holds.push({ x: x + (i % 2 ? 0.2 : -0.2), y }); // a little zigzag, so it reads as climbing
    } else {
      // Sideways holds sit below the upper hand (under the body's center), so Up can't take
      // them: you have to choose the side.
      if (!across) y -= TRAVERSE_DROP;
      across = true;
      x += m === "R" ? STEP : -STEP;
      holds.push({ x, y });
    }
  });
  return { holds, start: [0, 1], top: holds.length - 1, reach: REACH, sequence: true };
}

const NATHAN = {
  climbs: { en: "Nathan climbs these", fr: "Nathan grimpe ce niveau" },
  sent: { en: "Nathan's latest send: his first N5, on 28 Sept 2026", fr: "Dernière réussite de Nathan : son premier N5, le 28 sept. 2026" },
  project: { en: "Nathan's next project: not sent yet", fr: "Prochain projet de Nathan : pas encore réussi" },
} as const;

export const GRADES: Grade[] = SPECS.map((s, i) => ({ name: `N${i + 1}`, color: s.color, grip: s.grip, jugEvery: s.jugEvery, nathan: NATHAN[s.status] }));

/**
 * The boulders round the shelf (mountain.ts BLOC_THETAS_DEG: N1–N5 east of the arena, N6–N7
 * west), each backed up to the cliff edge, its face turned to the mountain's foot.
 */
export const BLOC_PARK: (Boulder & { grade: Grade })[] = SPECS.map((s, i) => {
  const theta = BLOC_THETAS_DEG[i]! * DEG;
  const foot = surfacePoint(theta, SHELF_Y + 1e-6);
  // Start backed to the edge, then pull in until its back really is on the shelf: the face
  // turns to the (leaning) mountain, so the back doesn't point straight out, and the shelf
  // narrows fast in places.
  const width = shelfWidth(theta);
  let across = (width - DEPTH / 2 - EDGE_MARGIN) / width;
  let center = shelfPoint(theta, across);
  let yaw = 0;
  for (let k = 0; k < 8; k++) {
    // Face (+Z local) toward the foot: yaw so (sin yaw, cos yaw) points at it.
    yaw = Math.atan2(foot[0] - center[0], foot[2] - center[2]);
    const back = [center[0] - Math.sin(yaw) * (DEPTH / 2), center[2] - Math.cos(yaw) * (DEPTH / 2)] as const;
    const overshoot = shelfOvershoot(back[0], back[1]) + EDGE_MARGIN;
    if (overshoot <= 0) break;
    across -= overshoot / width;
    center = shelfPoint(theta, across);
  }
  const grade = GRADES[i]!;
  const route = problemRoute(s.moves);
  const xs = route.holds.map((h) => h.x);
  const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
  const top = route.holds[route.top]!.y;
  // Sized to its problem: the chain centered on the face, the top hold just under the lip.
  const center0 = (minX + maxX) / 2;
  const shifted: Route = { ...route, holds: route.holds.map((h) => ({ x: h.x - center0, y: h.y })) };
  return {
    id: `bloc-${grade.name.toLowerCase()}`,
    label: { en: `${grade.name} boulder`, fr: `Bloc ${grade.name}` },
    center,
    yaw,
    lean: s.lean * DEG,
    width: Math.max(3.6, maxX - minX + 2),
    depth: DEPTH,
    height: top + 0.2,
    startX: 0,
    segments: [],
    route: shifted,
    grade,
  };
});

/** How far a ground point lies past the shelf's cliff edge (negative: that far inside it). */
function shelfOvershoot(x: number, z: number): number {
  const theta = Math.atan2(-(x - VALLEY_CENTER[0]), z - VALLEY_CENTER[2]);
  const foot = surfacePoint(theta, SHELF_Y + 1e-6);
  const edge = Math.hypot(foot[0] - VALLEY_CENTER[0], foot[2] - VALLEY_CENTER[2]) + shelfWidth(theta);
  return Math.hypot(x - VALLEY_CENTER[0], z - VALLEY_CENTER[2]) - edge;
}
