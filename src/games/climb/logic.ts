/**
 * Climbing rules (pure, no three.js — eng review 9A).
 *
 * The wall is a 2D plane: x = sideways, y = height, in meters. The climber has two
 * hands on holds; the body hangs at their midpoint. Grabbing a reachable hold moves
 * the LOWER hand there (the trailing hand leapfrogs), which is how people actually
 * climb and keeps both keyboard and tap input predictable.
 *
 *   hold within `reach` of the body center ──grab──▶ lower hand moves
 *                                                     │
 *                          top hold grabbed? ──yes──▶ finishedAt = now
 */

export type Hold = { x: number; y: number };

export type Route = {
  holds: Hold[];
  /** Indices of the two starting holds (left hand, right hand). */
  start: [number, number];
  /** Index of the finishing hold. */
  top: number;
  /** Max distance from the body center to a grabbable hold. */
  reach: number;
};

export type ClimbState = {
  left: number;
  right: number;
  startedAt: number;
  finishedAt: number | null;
};

export function initClimb(route: Route, now: number): ClimbState {
  return { left: route.start[0], right: route.start[1], startedAt: now, finishedAt: null };
}

function hold(route: Route, index: number): Hold {
  const h = route.holds[index];
  if (!h) throw new Error(`Route has no hold #${index}`);
  return h;
}

export function bodyCenter(route: Route, state: ClimbState): Hold {
  const l = hold(route, state.left);
  const r = hold(route, state.right);
  return { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2 };
}

/** Holds the climber can grab right now (not already held, within reach). */
export function reachableHolds(route: Route, state: ClimbState): number[] {
  if (state.finishedAt !== null) return [];
  const c = bodyCenter(route, state);
  return route.holds.flatMap((h, i) => {
    if (i === state.left || i === state.right) return [];
    return Math.hypot(h.x - c.x, h.y - c.y) <= route.reach ? [i] : [];
  });
}

/** Grab a hold. Unreachable or already-held holds leave the state unchanged. */
export function grab(route: Route, state: ClimbState, index: number, now: number): ClimbState {
  if (!reachableHolds(route, state).includes(index)) return state;
  const leftIsLower = hold(route, state.left).y <= hold(route, state.right).y;
  const next = leftIsLower ? { ...state, left: index } : { ...state, right: index };
  return index === route.top ? { ...next, finishedAt: now } : next;
}

/**
 * Keyboard helper: the reachable hold that best matches a direction. Any hold in that
 * half-plane qualifies (so "up" still finds a hold that is up-and-sideways); among them,
 * the best-aligned wins, with a small bonus for distance covered. Null if nothing lies that way.
 */
export function pickInDirection(route: Route, state: ClimbState, dir: Hold): number | null {
  const len = Math.hypot(dir.x, dir.y);
  if (len === 0) return null;
  const c = bodyCenter(route, state);
  let best: number | null = null;
  let bestScore = 0;
  for (const i of reachableHolds(route, state)) {
    const h = hold(route, i);
    const dx = h.x - c.x;
    const dy = h.y - c.y;
    const dist = Math.hypot(dx, dy);
    const along = (dx * dir.x + dy * dir.y) / len;
    if (dist === 0 || along <= 0) continue;
    const score = along / dist + along * 0.1;
    if (best === null || score > bestScore) {
      best = i;
      bestScore = score;
    }
  }
  return best;
}

/** Seconds spent on the route (frozen once finished). */
export function elapsedSeconds(state: ClimbState, now: number): number {
  return ((state.finishedAt ?? now) - state.startedAt) / 1000;
}
