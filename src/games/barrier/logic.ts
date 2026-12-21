/**
 * The barrier fight (a secret): the enemy from Nathan's high school 3D game, a boom
 * barrier, comes alive and hops after you. You get an HP bar and a pair of pistols. Beat
 * it once and it doesn't come back alone: the next fight is a herd, closing in from all
 * around you, and every herd you beat doubles the next. Pure (9A): no three.js, no React.
 * Ground plane only (x, z), meters and seconds.
 */

export type Vec2 = [number, number];
export type Barrier = {
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  /** Seconds left of the white hit flash. */
  hurt: number;
  /** Seconds into its slam (0: not attacking). */
  slam: number;
  /** This slam hit you (it hops back once the arm's up again). */
  struck: boolean;
  /** Seconds since it went down (-1: still standing). */
  down: number;
  /** It went down to the gauntlet's snap: it crumbles to dust instead of toppling. */
  dust?: boolean;
  /** Its own way in: which side it swings wide on (-1..1), its weave, its pace (speed x). */
  flank: number;
  phase: number;
  pace: number;
  /** Seconds left of a lunge (a burst of speed when close), and until it can lunge again. */
  lunge: number;
  lungeIn: number;
};
/**
 * The valley's obstacles as a grid (world/snakeMap: buildings, trees, rocks, hills, the
 * mountain). Barriers walk around them, never through. Off the grid is open meadow.
 */
export type Nav = { cols: number; rows: number; blocked: Uint8Array; origin: Vec2; cell: number };
export type Bullet = { x: number; z: number; dx: number; dz: number; ttl: number };
export type Result = "won" | "lost" | "gave-up";
export type Fight = {
  round: number;
  home: Vec2;
  playerHp: number;
  barriers: Barrier[];
  bullets: Bullet[];
  /** Seconds of safety left after taking a hit. */
  invulnerable: number;
  /** Seconds until the pistols can fire again. */
  cooldown: number;
  /** Which pistol fires next (they alternate). */
  hand: 1 | -1;
  result: Result | null;
  /** Seconds since the fight began (barriers wake up after WAKE_UP). */
  age: number;
  nav: Nav | null;
  /** Path distance to you from every cell (rebuilt as you move); null off the grid. */
  field: Float32Array | null;
  fieldCell: number;
  fieldAge: number;
};
export type Input = { player: Vec2; /** Unit vector the player faces. */ facing: Vec2; fire: boolean; /** Rolling through your i-frames: a slam misses. */ dodging?: boolean };
export type Event = "shot" | "hit" | "down" | "hurt" | Result;

export const PLAYER_HP = 5;
/** Round 1: one tough barrier. Every fight after a win: a herd of weaker ones. */
export const BOSS_HP = 20;
export const SWARM = 5;
/** The biggest herd (it doubles each win up to here: 5, 10, 20, 40). */
export const MAX_SWARM = 40;
export const SWARM_HP = 6;
/** How far out the herd appears (meters from you), scattered all around you. */
export const SWARM_NEAR = 14;
export const SWARM_FAR = 32;
const SWARM_GAP = 2.5;
export const BOSS_SPEED = 6.2; // walking is 5.5 m/s: it catches you. Running (9) still gets away
export const SWARM_SPEED = 6; // each one 0.85x to 1.15x: walking backward (5.5) won't shake a herd
/** A lunge: a burst of speed when it's close, every few seconds. */
export const LUNGE_SPEED = 1.8;
export const LUNGE_RANGE = 8;
const LUNGE_TIME = 0.45;
export const REACH = 1.8; // in reach, it attacks
export const HIT_RADIUS = 0.8;
export const BULLET_SPEED = 32;
export const RANGE = 30;
export const FIRE_EVERY = 0.18;
export const INVULNERABLE = 0.9;
/** Shots snap to the nearest barrier within this angle of where you face (tank controls are hard to aim). */
export const AIM_CONE = (8 * Math.PI) / 180;
/** Run this far from its spot and the barrier gives up. */
export const LEASH = 80;
/** Seconds the barriers stand still at the start. */
export const WAKE_UP = 0.6;
/**
 * Its attack: the arm lifts, then slams down in front of it, where it lands at SLAM_LANDS
 * of the way through. It stands still meanwhile: get out from under it and it misses.
 */
export const SLAM_TIME = 0.6;
export const SLAM_LANDS = 0.75;
/** How far in front of it the slam still hits (the arm is long). */
export const SLAM_REACH = REACH * 1.3;
const KNOCKBACK = 3;
const SPACING = 1.8;

/** How many barriers a round brings: one, then a herd that doubles each round. */
export const swarmSize = (round: number) => (round <= 1 ? 1 : Math.min(MAX_SWARM, SWARM * 2 ** (round - 2)));

// --- The valley grid: where a barrier may stand, and the way to you -------------------

/** The grid cell under a point (-1 off the grid). */
export function navCell(nav: Nav, x: number, z: number): number {
  const c = Math.floor((x - nav.origin[0]) / nav.cell);
  const r = Math.floor((z - nav.origin[1]) / nav.cell);
  return c < 0 || r < 0 || c >= nav.cols || r >= nav.rows ? -1 : r * nav.cols + c;
}
/** Whether a barrier may stand here (off the grid is open meadow). */
export const isFree = (nav: Nav | null, x: number, z: number) => {
  if (!nav) return true;
  const c = navCell(nav, x, z);
  return c < 0 || !nav.blocked[c];
};
const cellCenter = (nav: Nav, cell: number): Vec2 => [
  nav.origin[0] + ((cell % nav.cols) + 0.5) * nav.cell,
  nav.origin[1] + (Math.floor(cell / nav.cols) + 0.5) * nav.cell,
];
const STEPS: [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];
/** A diagonal step may not cut a blocked corner. */
function canStep(nav: Nav, c: number, r: number, dc: number, dr: number): boolean {
  const [nc, nr] = [c + dc, r + dr];
  if (nc < 0 || nr < 0 || nc >= nav.cols || nr >= nav.rows || nav.blocked[nr * nav.cols + nc]) return false;
  return dc === 0 || dr === 0 || (!nav.blocked[r * nav.cols + nc] && !nav.blocked[nr * nav.cols + c]);
}

/**
 * How far out (meters of path) the path field reaches, so rebuilding it stays cheap (a
 * couple of ms): past it, barriers head straight for you (sliding along what's in the way).
 */
export const FIELD_REACH = 52;

/**
 * Path distance (in cells) from every free cell within `reach` of `target` to it
 * (Dijkstra, 8 directions); Infinity beyond, or where there's no way through.
 */
export function distanceField(nav: Nav, target: number, reach = Infinity): Float32Array {
  const dist = new Float32Array(nav.cols * nav.rows).fill(Infinity);
  dist[target] = 0;
  // A binary heap of cells by distance.
  const heap: number[] = [target];
  const less = (a: number, b: number) => dist[heap[a]!]! < dist[heap[b]!]!;
  const swap = (a: number, b: number) => ([heap[a], heap[b]] = [heap[b]!, heap[a]!]);
  while (heap.length) {
    const cell = heap[0]!;
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ; ) {
        const [l, r] = [i * 2 + 1, i * 2 + 2];
        let m = i;
        if (l < heap.length && less(l, m)) m = l;
        if (r < heap.length && less(r, m)) m = r;
        if (m === i) break;
        swap(i, m);
        i = m;
      }
    }
    if (dist[cell]! > reach) continue;
    const [c, r] = [cell % nav.cols, Math.floor(cell / nav.cols)];
    for (const [dc, dr, cost] of STEPS) {
      if (!canStep(nav, c, r, dc, dr)) continue;
      const next = (r + dr) * nav.cols + c + dc;
      const d = dist[cell]! + cost;
      if (d >= dist[next]!) continue;
      dist[next] = d;
      heap.push(next);
      for (let i = heap.length - 1; i > 0; ) {
        const up = (i - 1) >> 1;
        if (!less(i, up)) break;
        swap(i, up);
        i = up;
      }
    }
  }
  return dist;
}

/** The way to you from a barrier: toward its neighboring cell nearest you by path, or null (no grid, or it's in your cell). */
function flow(f: Fight, b: Barrier): Vec2 | null {
  const { nav, field } = f;
  if (!nav || !field) return null;
  const cell = navCell(nav, b.x, b.z);
  if (cell < 0 || !Number.isFinite(field[cell]!)) return null;
  const [c, r] = [cell % nav.cols, Math.floor(cell / nav.cols)];
  let best = cell;
  for (const [dc, dr] of STEPS) {
    if (!canStep(nav, c, r, dc, dr)) continue;
    const next = (r + dr) * nav.cols + c + dc;
    if (field[next]! < field[best]!) best = next;
  }
  if (best === cell) return null;
  const [tx, tz] = cellCenter(nav, best);
  const d = Math.hypot(tx - b.x, tz - b.z) || 1;
  return [(tx - b.x) / d, (tz - b.z) / d];
}

/** Rebuilds the path field when you've moved to another cell (at most 4 times a second). */
function updateField(f: Fight, player: Vec2, dt: number) {
  f.fieldAge += dt;
  if (!f.nav) return;
  let cell = navCell(f.nav, player[0], player[1]);
  // Standing right against something: path to the nearest free cell beside you.
  if (cell >= 0 && f.nav.blocked[cell]) {
    const [c, r] = [cell % f.nav.cols, Math.floor(cell / f.nav.cols)];
    cell = -1;
    for (const [dc, dr] of STEPS) {
      const [nc, nr] = [c + dc, r + dr];
      if (nc >= 0 && nr >= 0 && nc < f.nav.cols && nr < f.nav.rows && !f.nav.blocked[nr * f.nav.cols + nc]) {
        cell = nr * f.nav.cols + nc;
        break;
      }
    }
  }
  if (cell === f.fieldCell || (f.field && f.fieldAge < 0.25)) return;
  f.fieldCell = cell;
  f.fieldAge = 0;
  f.field = cell < 0 ? null : distanceField(f.nav, cell, FIELD_REACH / f.nav.cell);
}

/** Moves a barrier by (mx, mz), but never into anything solid: it slides along instead. */
function tryMove(f: Fight, b: Barrier, mx: number, mz: number, fallback?: Vec2) {
  const len = Math.hypot(mx, mz);
  const options: Vec2[] = [[mx, mz], ...(fallback ? [[fallback[0] * len, fallback[1] * len] as Vec2] : []), [mx, 0], [0, mz]];
  for (const [ox, oz] of options) {
    if (isFree(f.nav, b.x + ox, b.z + oz)) {
      b.x += ox;
      b.z += oz;
      return;
    }
  }
}

/**
 * A fight: round 1 is the barrier at its spot; later rounds, a herd scattered around
 * `player`. `nav`: the valley's obstacles (none: open ground, e.g. in unit tests).
 */
export function start(round: number, home: Vec2, player: Vec2 = home, nav: Nav | null = null): Fight {
  let seed = round * 7919 + 17;
  const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const make = (x: number, z: number, hp: number, i: number): Barrier => ({
    x,
    z,
    hp,
    maxHp: hp,
    hurt: 0,
    slam: 0,
    struck: false,
    down: -1,
    // Alternate sides, so a herd splits round both your flanks.
    flank: (i % 2 === 0 ? 1 : -1) * (0.4 + rand() * 0.6),
    phase: rand() * Math.PI * 2,
    pace: round <= 1 ? 1 : 0.85 + rand() * 0.3,
    lunge: 0,
    lungeIn: 1 + rand() * 2,
  });
  const n = swarmSize(round);
  const barriers: Barrier[] = [];
  if (round <= 1) barriers.push(make(home[0], home[1], BOSS_HP, 0));
  else {
    // Scattered all around you: each gets its own slice of the circle (so no side is safe),
    // at a random angle within it and a random distance, on open ground, never on top of another.
    for (let i = 0; i < n; i++) {
      let spot: Vec2 = [0, 0];
      for (let tries = 0; tries < 60; tries++) {
        const a = ((i + 0.1 + rand() * 0.8) / n) * Math.PI * 2;
        const r = SWARM_NEAR + rand() * (SWARM_FAR - SWARM_NEAR);
        spot = [player[0] + Math.cos(a) * r, player[1] + Math.sin(a) * r];
        if (isFree(nav, spot[0], spot[1]) && barriers.every((b) => Math.hypot(b.x - spot[0], b.z - spot[1]) > SWARM_GAP)) break;
      }
      barriers.push(make(spot[0], spot[1], SWARM_HP, i));
    }
  }
  // You start right beside it: a moment to back off before it's awake and can hurt you.
  return {
    round,
    home,
    playerHp: PLAYER_HP,
    barriers,
    bullets: [],
    invulnerable: WAKE_UP * 2,
    cooldown: 0,
    hand: 1,
    result: null,
    age: 0,
    nav,
    field: null,
    fieldCell: -2,
    fieldAge: 0,
  };
}

export const standing = (f: Fight) => f.barriers.filter((b) => b.down < 0);

/** Where a shot goes: straight ahead, or at the nearest barrier inside the aim cone. */
export function aim(f: Fight, player: Vec2, facing: Vec2): Vec2 {
  let best: Vec2 = facing;
  let bestDist = RANGE;
  for (const b of standing(f)) {
    const [dx, dz] = [b.x - player[0], b.z - player[1]];
    const d = Math.hypot(dx, dz);
    if (d < 1e-6 || d > bestDist) continue;
    const cos = (dx * facing[0] + dz * facing[1]) / d;
    if (cos >= Math.cos(AIM_CONE)) {
      best = [dx / d, dz / d];
      bestDist = d;
    }
  }
  return best;
}

/** Advances the fight by dt seconds. Mutates `f`; returns what happened (for sound, flashes). */
export function step(f: Fight, dt: number, input: Input): Event[] {
  const events: Event[] = [];
  for (const b of f.barriers) {
    b.hurt = Math.max(0, b.hurt - dt);
    if (b.down >= 0) b.down += dt;
  }
  f.bullets = f.bullets.filter((s) => (s.ttl -= dt) > 0);
  if (f.result) return events;

  const [px, pz] = input.player;
  f.age += dt;
  updateField(f, input.player, dt);
  f.cooldown = Math.max(0, f.cooldown - dt);
  f.invulnerable = Math.max(0, f.invulnerable - dt);

  // Fire: the pistols alternate, each from its own side.
  if (input.fire && f.cooldown === 0) {
    const [dx, dz] = aim(f, input.player, input.facing);
    const side = 0.45 * f.hand;
    f.bullets.push({ x: px - dz * side + dx * 0.6, z: pz + dx * side + dz * 0.6, dx, dz, ttl: RANGE / BULLET_SPEED });
    f.hand = f.hand === 1 ? -1 : 1;
    f.cooldown = FIRE_EVERY;
    events.push("shot");
  }

  // Bullets fly, in small steps so a fast one can't skip past a barrier.
  const sub = Math.max(1, Math.ceil((BULLET_SPEED * dt) / (HIT_RADIUS / 2)));
  for (let k = 0; k < sub; k++) {
    for (const s of f.bullets) {
      if (s.ttl <= 0) continue;
      s.x += (s.dx * BULLET_SPEED * dt) / sub;
      s.z += (s.dz * BULLET_SPEED * dt) / sub;
      const target = standing(f).find((b) => Math.hypot(b.x - s.x, b.z - s.z) < HIT_RADIUS);
      if (!target) continue;
      s.ttl = 0;
      target.hp -= 1;
      target.hurt = 0.07;
      events.push("hit");
      if (target.hp <= 0) {
        target.down = 0;
        events.push("down");
      }
    }
  }
  f.bullets = f.bullets.filter((s) => s.ttl > 0);

  // The barriers hop after you, keeping a little apart.
  const alive = f.age < WAKE_UP ? [] : standing(f);
  const speed = f.round <= 1 ? BOSS_SPEED : SWARM_SPEED;
  for (const b of alive) {
    let [dx, dz] = [px - b.x, pz - b.z];
    const d = Math.hypot(dx, dz);
    if (b.slam > 0) {
      // Mid-slam: planted. The arm lands; if you're still under it, it hurts.
      const before = b.slam;
      b.slam += dt;
      const lands = SLAM_TIME * SLAM_LANDS;
      if (before < lands && b.slam >= lands && d < SLAM_REACH && f.invulnerable === 0 && !input.dodging) {
        f.playerHp -= 1;
        f.invulnerable = INVULNERABLE;
        b.struck = true;
        events.push("hurt");
      }
      if (b.slam >= SLAM_TIME) {
        b.slam = 0;
        // It hops back after a hit, giving you room.
        if (b.struck) {
          const back = d || 1;
          tryMove(f, b, (-dx / back) * KNOCKBACK, (-dz / back) * KNOCKBACK);
          b.struck = false;
        }
      }
      continue;
    }
    if (d < REACH) {
      b.slam = 1e-6;
      continue;
    }
    // The way in: along the path round obstacles (straight at you when close or in the open)...
    const way = (d > 3 && flow(f, b)) || ([dx / d, dz / d] as Vec2);
    const [wx, wz] = way;
    // ...swinging wide on its own side while far (a herd comes at you from the flanks, not
    // in a line), weaving as it comes, and keeping clear of the others.
    const wide = b.flank * 0.9 * Math.min(1, Math.max(0, (d - 5) / 12));
    const weave = Math.sin(f.age * 2.6 + b.phase) * 0.35 * Math.min(1, d / 4);
    [dx, dz] = [wx - wz * (wide + weave), wz + wx * (wide + weave)];
    for (const o of alive) {
      if (o === b) continue;
      const [ox, oz] = [b.x - o.x, b.z - o.z];
      const od = Math.hypot(ox, oz);
      if (od > 1e-6 && od < SPACING) [dx, dz] = [dx + (ox / od) * (SPACING - od), dz + (oz / od) * (SPACING - od)];
    }
    // Close in, it lunges every few seconds: backing off while shooting isn't enough.
    b.lungeIn -= dt;
    if (b.lunge > 0) b.lunge -= dt;
    else if (d < LUNGE_RANGE && b.lungeIn <= 0) {
      b.lunge = LUNGE_TIME;
      b.lungeIn = 2.2 + (b.phase / (Math.PI * 2)) * 1.5;
    }
    const n = Math.hypot(dx, dz) || 1;
    const move = Math.min(speed * b.pace * (b.lunge > 0 ? LUNGE_SPEED : 1) * dt, Math.max(0, d - REACH * 0.8));
    tryMove(f, b, (dx / n) * move, (dz / n) * move, way);
  }

  if (standing(f).length === 0) f.result = "won";
  else if (f.playerHp <= 0) f.result = "lost";
  else if (Math.hypot(px - f.home[0], pz - f.home[1]) > LEASH) f.result = "gave-up";
  if (f.result) events.push(f.result);
  return events;
}

/** The next fight: the first is one barrier; each win after that sends a bigger herd. */
export const nextRound = (wins: number) => wins + 1;

/**
 * The gauntlet's snap: half the barriers standing turn to dust, picked evenly through the
 * herd; a lone barrier loses half its HP instead. Returns how many turned to dust.
 */
export function snap(f: Fight): number {
  if (f.result) return 0;
  const up = standing(f);
  if (up.length === 1) {
    const b = up[0]!;
    b.hp = Math.max(1, Math.ceil(b.hp / 2));
    b.hurt = 0.3;
    return 0;
  }
  const dusted = up.filter((_, i) => i % 2 === 1);
  for (const b of dusted) Object.assign(b, { hp: 0, down: 0, dust: true });
  return dusted.length;
}

/** A melee weapon's damage in barrier HP (a pistol shot is 1): a jab ~1, the brush's slam ~4. */
export const MELEE_PER_HP = 3;

/**
 * A swing of yours lands on a standing barrier (games/armed: the brush or the blade in this
 * fight): damage in the fight core's points, knocked back along `dir` (unit) by `push` m.
 */
export function strike(f: Fight, b: Barrier, damage: number, dir: Vec2, push: number): Event[] {
  if (f.result || b.down >= 0 || b.hp <= 0) return [];
  b.hp -= Math.max(1, Math.round(damage / MELEE_PER_HP));
  b.hurt = 0.1;
  b.slam = 0;
  tryMove(f, b, dir[0] * push, dir[1] * push);
  if (b.hp > 0) return ["hit"];
  b.down = 0;
  return ["hit", "down"];
}
