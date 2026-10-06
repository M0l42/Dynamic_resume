/**
 * Two-bone inverse kinematics as pure math (no three): given a limb's root, its two bone
 * lengths and a target for the tip, where the middle joint (elbow, knee) goes. The avatar's
 * poses (the gym's lifts, climbing, parkour) put hands and feet on targets with this.
 */

export type V3 = [number, number, number];

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const unit = (a: V3): V3 => scale(a, 1 / (len(a) || 1));

/** How far short of a fully straight (or folded) limb to stay, so the elbow always has a bend to point somewhere. */
const SLACK = 0.002;

export type Limb = {
  /** Where the middle joint goes. */
  mid: V3;
  /** Where the tip ends up: the target, or the nearest reachable point toward it. */
  tip: V3;
};

/**
 * Solves the limb from `root`: bones of length `l1` (root to middle) and `l2` (middle to tip),
 * the tip reaching for `target`, the middle joint bending toward `pole` (a direction, not a point).
 * Out of reach, the limb straightens toward the target.
 */
export function solveTwoBone(root: V3, l1: number, l2: number, target: V3, pole: V3): Limb {
  const toTarget = sub(target, root);
  const reach = Math.min(Math.max(len(toTarget), Math.abs(l1 - l2) + SLACK), l1 + l2 - SLACK);
  const dir = len(toTarget) > 1e-9 ? unit(toTarget) : unit(pole);
  const tip = add(root, scale(dir, reach));
  // Along the line root→tip the middle joint sits at x, and h off to the side (the law of cosines).
  const x = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  // The pole direction, made perpendicular to the line; a pole along the line has no bend to give: any side will do.
  let side = sub(pole, scale(dir, dot(pole, dir)));
  if (len(side) < 1e-6) side = Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  side = unit(sub(side, scale(dir, dot(side, dir))));
  return { mid: add(add(root, scale(dir, x)), scale(side, h)), tip };
}
