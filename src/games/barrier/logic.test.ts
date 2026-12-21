import { describe, expect, it } from "vitest";
import {
  AIM_CONE,
  BOSS_HP,
  BOSS_SPEED,
  LEASH,
  LUNGE_SPEED,
  MAX_SWARM,
  PLAYER_HP,
  SLAM_REACH,
  SLAM_TIME,
  SWARM,
  SWARM_FAR,
  SWARM_HP,
  SWARM_NEAR,
  WAKE_UP,
  aim,
  distanceField,
  isFree,
  navCell,
  nextRound,
  standing,
  start,
  step,
  snap,
  swarmSize,
  type Fight,
  type Input,
  type Nav,
} from "./logic";

const DT = 1 / 60;
const run = (f: Fight, seconds: number, input: (f: Fight) => Input) => {
  const events: string[] = [];
  for (let t = 0; t < seconds && !f.result; t += DT) events.push(...step(f, DT, input(f)));
  return events;
};

describe("barrier fight", () => {
  it("starts with one tough barrier, then a herd that doubles with every win (up to a cap)", () => {
    expect(nextRound(0)).toBe(1);
    expect([1, 2, 3, 4, 5, 6].map(swarmSize)).toEqual([1, SWARM, SWARM * 2, SWARM * 4, MAX_SWARM, MAX_SWARM]);
    expect(start(nextRound(2), [0, 0]).barriers).toHaveLength(SWARM * 2);
    const boss = start(1, [0, 0]);
    expect(boss.barriers).toHaveLength(1);
    expect(boss.barriers[0]!.hp).toBe(BOSS_HP);
    expect(boss.playerHp).toBe(PLAYER_HP);
    const swarm = start(2, [0, 0]);
    expect(swarm.barriers).toHaveLength(SWARM);
    expect(swarm.barriers.every((b) => b.hp === SWARM_HP)).toBe(true);
  });

  it("brings the herd in from all around you, not from its spot", () => {
    const player: [number, number] = [50, -20];
    const herd = start(4, [0, 0], player);
    expect(herd.barriers).toHaveLength(SWARM * 4);
    const angles = herd.barriers.map((b) => Math.atan2(b.z - player[1], b.x - player[0]));
    const dists = herd.barriers.map((b) => Math.hypot(b.x - player[0], b.z - player[1]));
    for (const d of dists) expect(d).toBeGreaterThanOrEqual(SWARM_NEAR - 1e-9);
    for (const d of dists) expect(d).toBeLessThanOrEqual(SWARM_FAR + 1e-9);
    // Spread out, not a neat ring: near ones and far ones.
    expect(Math.max(...dists) - Math.min(...dists)).toBeGreaterThan((SWARM_FAR - SWARM_NEAR) / 2);
    // Every quarter around you has some.
    for (let q = 0; q < 4; q++) expect(angles.some((a) => Math.floor(((a + Math.PI) / (Math.PI / 2)) % 4) === q)).toBe(true);
    for (const round of [2, 3, 4, 5]) {
      const h = start(round, [0, 0], player).barriers;
      for (const a of h) for (const b of h) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(2);
    }
  });

  it("chases you at its own pace, and gives up past the leash", () => {
    const f = start(1, [0, 0]);
    run(f, WAKE_UP, () => ({ player: [20, 0], facing: [0, 1], fire: false })); // it wakes up first
    const woke = f.barriers[0]!.x;
    run(f, 1, () => ({ player: [20, 0], facing: [0, 1], fire: false }));
    // It weaves a little on the way, so it gains a bit under its full speed.
    expect(f.barriers[0]!.x - woke).toBeGreaterThan(BOSS_SPEED * 0.8);
    expect(f.barriers[0]!.x - woke).toBeLessThanOrEqual(BOSS_SPEED + 1e-6);
    expect(Math.abs(f.barriers[0]!.z)).toBeLessThan(4); // swinging wide and weaving, but coming
    step(f, DT, { player: [LEASH + 1, 0], facing: [0, 1], fire: false });
    expect(f.result).toBe("gave-up");
  });

  it("aims at a barrier inside the cone, straight ahead otherwise", () => {
    const f = start(1, [10, 1]);
    const at = aim(f, [0, 0], [1, 0]);
    expect(Math.atan2(at[1], at[0])).toBeCloseTo(Math.atan2(1, 10), 5);
    const off = start(1, [0, 10]); // 90° off to the side: out of the cone
    expect(Math.atan2(10, 0)).toBeGreaterThan(AIM_CONE);
    expect(aim(off, [0, 0], [1, 0])).toEqual([1, 0]);
  });

  it("goes down after enough hits: holding fire while backing off wins", () => {
    const f = start(1, [0, 12]);
    let z = 0;
    const events = run(f, 20, () => ({ player: [0, (z -= BOSS_SPEED * DT * 0.5)], facing: [0, 1], fire: true }));
    expect(f.result).toBe("won");
    expect(events.filter((e) => e === "hit")).toHaveLength(BOSS_HP);
    expect(events).toContain("down");
    expect(standing(f)).toHaveLength(0);
  });

  it("hurts you when it reaches you, then gives you a moment, until you're out", () => {
    const f = start(1, [0, 0]);
    const events = run(f, 30, () => ({ player: [0, 0.5], facing: [0, 1], fire: false }));
    expect(f.result).toBe("lost");
    expect(events.filter((e) => e === "hurt")).toHaveLength(PLAYER_HP);
    expect(f.playerHp).toBe(0);
  });

  it("gives you a moment at the start: it stands still, and can't hurt you yet", () => {
    const f = start(1, [0, 0]);
    step(f, 0.3, { player: [1, 0], facing: [0, 1], fire: false });
    expect(f.barriers[0]!.x).toBe(0);
    expect(f.playerHp).toBe(PLAYER_HP);
  });

  it("lifts its arm before it slams: get out from under it in time and it misses", () => {
    const f = start(1, [0, 0]);
    run(f, WAKE_UP + 0.05, () => ({ player: [1.5, 0], facing: [-1, 0], fire: false }));
    expect(f.barriers[0]!.slam).toBeGreaterThan(0); // winding up
    // Run (9 m/s) until the arm lands.
    let x = 1.5;
    const events: string[] = [];
    for (let t = 0; t < SLAM_TIME; t += DT) events.push(...step(f, DT, { player: [(x += 9 * DT), 0], facing: [-1, 0], fire: false }));
    expect(events).not.toContain("hurt");
    expect(x - f.barriers[0]!.x).toBeGreaterThan(SLAM_REACH);
  });

  it("keeps a herd from stacking into one spot", () => {
    const f = start(2, [0, 0]);
    run(f, 2.5, () => ({ player: [0, 0], facing: [0, 1], fire: false }));
    for (const x of f.barriers) for (const y of f.barriers) if (x !== y) expect(Math.hypot(x.x - y.x, x.z - y.z)).toBeGreaterThan(1);
  });

  it("walks round a wall to get you, never through it", () => {
    // A 40 m square of 1 m cells with a wall down the middle, a gap at the far end.
    const nav: Nav = { cols: 40, rows: 40, blocked: new Uint8Array(40 * 40), origin: [0, 0], cell: 1 };
    for (let r = 0; r < 32; r++) nav.blocked[r * 40 + 20] = 1;
    const f = start(1, [10.5, 10.5], [10.5, 10.5], nav);
    const player: [number, number] = [30.5, 10.5];
    let crossedWall = false;
    run(f, 20, () => {
      const b = f.barriers[0]!;
      if (!isFree(nav, b.x, b.z)) crossedWall = true;
      return { player, facing: [0, 1], fire: false };
    });
    expect(crossedWall).toBe(false);
    // It got to you (the long way round, through the gap).
    expect(f.playerHp).toBeLessThan(PLAYER_HP);
  });

  it("paths by distance round obstacles (Dijkstra over the grid)", () => {
    const nav: Nav = { cols: 5, rows: 5, blocked: new Uint8Array(25), origin: [0, 0], cell: 1 };
    for (const r of [0, 1, 2, 3]) nav.blocked[r * 5 + 2] = 1; // wall, open at the bottom row
    const field = distanceField(nav, navCell(nav, 4.5, 0.5));
    expect(field[navCell(nav, 3.5, 0.5)]).toBe(1);
    expect(Number.isFinite(field[navCell(nav, 0.5, 0.5)]!)).toBe(true);
    // From the far side it goes round through the gap: longer than straight across.
    expect(field[navCell(nav, 0.5, 0.5)]!).toBeGreaterThan(4);
    expect(field[navCell(nav, 2.5, 1.5)]).toBe(Infinity);
  });

  it("comes at you from the flanks: two starting side by side split round both sides", () => {
    const f = start(2, [0, 0]);
    f.barriers = f.barriers.slice(0, 2);
    Object.assign(f.barriers[0]!, { x: 25, z: 0 });
    Object.assign(f.barriers[1]!, { x: 25, z: 0.5 });
    expect(Math.sign(f.barriers[0]!.flank)).not.toBe(Math.sign(f.barriers[1]!.flank));
    run(f, WAKE_UP + 1.5, () => ({ player: [0, 0], facing: [1, 0], fire: false }));
    expect(Math.abs(f.barriers[0]!.z - f.barriers[1]!.z)).toBeGreaterThan(4);
  });

  it("lunges when it's close: running flat out is the way to get away", () => {
    // You walk away from it (5.5 m/s); its fastest step is a lunge, well over its cruising speed.
    const f = start(1, [0, 0]);
    let px = 6;
    let top = 0;
    for (let t = 0; t < WAKE_UP + 4; t += DT) {
      const before = f.barriers[0]!.x;
      step(f, DT, { player: [(px += 5.5 * DT), 0], facing: [-1, 0], fire: false });
      top = Math.max(top, (f.barriers[0]!.x - before) / DT);
    }
    expect(top).toBeGreaterThan(BOSS_SPEED * 1.4);
    expect(top).toBeLessThanOrEqual(BOSS_SPEED * LUNGE_SPEED + 1e-6);
  });
});

describe("the gauntlet's snap", () => {
  it("turns half a herd to dust, and halves a lone barrier's HP", () => {
    const herd = start(3, [0, 0]); // 10
    expect(snap(herd)).toBe(5);
    expect(standing(herd)).toHaveLength(5);
    expect(herd.barriers.filter((b) => b.dust)).toHaveLength(5);
    const boss = start(1, [0, 0]);
    expect(snap(boss)).toBe(0);
    expect(boss.barriers[0]!.hp).toBe(BOSS_HP / 2);
  });
});

describe("melee on the barrier (games/armed)", () => {
  it("a swing takes HP (a pistol shot is 1) and knocks it back; the last one down wins", async () => {
    const { strike, MELEE_PER_HP } = await import("./logic");
    const f = start(1, [0, 0]);
    const b = f.barriers[0]!;
    expect(strike(f, b, 4 * MELEE_PER_HP, [0, 1], 1)).toEqual(["hit"]);
    expect(b.hp).toBe(BOSS_HP - 4);
    expect(b.z).toBeGreaterThan(0.5);
    expect(strike(f, b, 1, [0, 1], 0)).toEqual(["hit"]);
    expect(b.hp).toBe(BOSS_HP - 5); // never less than 1
    strike(f, b, 100 * MELEE_PER_HP, [0, 1], 0);
    expect(b.down).toBe(0);
    expect(strike(f, b, 3, [0, 1], 0)).toEqual([]);
    expect(step(f, DT, { player: [5, 5], facing: [0, 1], fire: false })).toContain("won");
  });
  it("a roll through your i-frames makes its slam miss", () => {
    const f = start(1, [0, 0]);
    const events = run(f, 30, () => ({ player: [0, 0.5], facing: [0, 1], fire: false, dodging: true }));
    expect(events).not.toContain("hurt");
    expect(f.playerHp).toBe(PLAYER_HP);
  });
});
