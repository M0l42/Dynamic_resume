/**
 * Climbing rules (pure, no three.js — eng review 9A).
 *
 * A route is 2D: x = sideways, y = up the rock, in meters (the world maps it onto a
 * wall or around the mountain). The climber has two hands on holds; the body hangs at
 * their midpoint. Grabbing a reachable hold moves the LOWER hand, unless the other hand
 * is clearly farther from the target (a traverse): then the trailing hand leapfrogs.
 * Going up, the lower hand moving keeps the zigzag rhythm; "lower only" stranded
 * traversers, and "farther only" picked the wrong hand on near-ties coming off a traverse.
 *
 *   hold within `reach` of the body center ──grab──▶ lower (or clearly trailing) hand moves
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
  /**
   * A graded problem (the bloc park): its holds are climbed in order, so the only hold you
   * can grab is the one after the highest you hold. No shortcuts: a grade's moves are its moves.
   */
  sequence?: boolean;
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
  if (route.sequence) {
    const next = Math.max(state.left, state.right) + 1;
    const h = route.holds[next];
    return h && Math.hypot(h.x - c.x, h.y - c.y) <= route.reach ? [next] : [];
  }
  return route.holds.flatMap((h, i) => {
    if (i === state.left || i === state.right) return [];
    return Math.hypot(h.x - c.x, h.y - c.y) <= route.reach ? [i] : [];
  });
}

/** Grab a hold. Unreachable or already-held holds leave the state unchanged. */
export function grab(route: Route, state: ClimbState, index: number, now: number): ClimbState {
  if (!reachableHolds(route, state).includes(index)) return state;
  const target = hold(route, index);
  const l = hold(route, state.left);
  const r = hold(route, state.right);
  const dl = Math.hypot(l.x - target.x, l.y - target.y);
  const dr = Math.hypot(r.x - target.x, r.y - target.y);
  // A clearly trailing hand moves; otherwise the lower one (a height tie: the farther one).
  const TRAILING = 0.5;
  const moveLeft =
    Math.abs(dl - dr) > TRAILING ? dl > dr : Math.abs(l.y - r.y) > 1e-9 ? l.y < r.y : dl >= dr;
  const next = moveLeft ? { ...state, left: index } : { ...state, right: index };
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
    // A graded problem wants the right key: within 60° of the move (Down won't traverse).
    if (route.sequence && along / dist < 0.5) continue;
    const score = along / dist + along * 0.1;
    if (best === null || score > bestScore) {
      best = i;
      bestScore = score;
    }
  }
  return best;
}

/**
 * Keyboard directions. Sideways moves lean slightly upward so a hold that's to the side
 * and a bit higher still counts as "right"; Down lets a climber back off a wrong move.
 */
export const CLIMB_DIRECTIONS = {
  up: { x: 0, y: 1 },
  down: { x: 0, y: -1 },
  left: { x: -1, y: 0.4 },
  right: { x: 1, y: 0.4 },
} as const;
export type ClimbDirection = keyof typeof CLIMB_DIRECTIONS;

const stateKey = (s: ClimbState) => `${s.left},${s.right}`;

/**
 * Shortest keyboard sequence from `state` to the top (breadth-first over direction
 * presses), or null if the top can't be reached from here. Used by tests to prove routes
 * are solvable and trap-free, and by the E2E hook to play a route like a human would.
 */
export function solveDirections(route: Route, state: ClimbState, maxStates = 5000): ClimbDirection[] | null {
  const start = { ...state, finishedAt: null };
  const queue: { s: ClimbState; path: ClimbDirection[] }[] = [{ s: start, path: [] }];
  const seen = new Set([stateKey(start)]);
  while (queue.length > 0 && seen.size < maxStates) {
    const { s, path } = queue.shift()!;
    for (const name of Object.keys(CLIMB_DIRECTIONS) as ClimbDirection[]) {
      const pick = pickInDirection(route, s, CLIMB_DIRECTIONS[name]);
      if (pick === null) continue;
      const next = grab(route, s, pick, 0);
      if (next.finishedAt !== null) return [...path, name];
      const key = stateKey(next);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ s: next, path: [...path, name] });
    }
  }
  return null;
}

/** Every state a keyboard player can reach from the start (for trap-freedom checks). */
export function reachableStates(route: Route, maxStates = 5000): ClimbState[] {
  const start = initClimb(route, 0);
  const out = [start];
  const seen = new Set([stateKey(start)]);
  for (let i = 0; i < out.length && out.length < maxStates; i++) {
    for (const dir of Object.values(CLIMB_DIRECTIONS)) {
      const pick = pickInDirection(route, out[i]!, dir);
      if (pick === null) continue;
      const next = grab(route, out[i]!, pick, 0);
      if (next.finishedAt !== null || seen.has(stateKey(next))) continue;
      seen.add(stateKey(next));
      out.push(next);
    }
  }
  return out;
}

/** Seconds spent on the route (frozen once finished). */
export function elapsedSeconds(state: ClimbState, now: number): number {
  return ((state.finishedAt ?? now) - state.startedAt) / 1000;
}
