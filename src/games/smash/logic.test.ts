import { describe, expect, it } from "vitest";
import { INTRO, STOCKS, smashLaunch, start, step, type Env, type Fight, type Input } from "./logic";
import { DODGE, HOLD } from "../fight/fighter";
import { FISTS } from "../fight/kits";

const JAB = FISTS.moves.jab!;
const SMASH = FISTS.moves.haymaker!;
const CHARGE = SMASH.charge!.max;

const DT = 1 / 60;
// A test stage: 16 m wide (x), from the mountain wall (z = -5) to the edge (z = +5).
const env: Env = {
  ground: (x, z) => (z < -5 ? "wall" : Math.abs(x) > 8 || z > 5 ? "drop" : "floor"),
  floorY: 0,
  respawn: [0, 0, 0],
};
const idle: Input = { you: [0, 0, 0], facing: [0, 1], attack: false, fell: false, away: false };

function fighting(foeAt: [number, number, number] = [0, 0, 1.2]): Fight {
  const f = start(foeAt);
  for (let t = 0; t <= INTRO + DT && f.phase === "intro"; t += DT) step(f, DT, idle, env);
  f.foe.dashIn = 99; // keep her from dashing unless a test wants it
  f.foe.shotIn = 99;
  return f;
}
/**
 * Holds F for `seconds` (0: a tap), releases, and lets the swing play out. She's held where
 * she stands until the swing (she'd back off from a charging smash otherwise).
 */
function swing(f: Fight, seconds: number, you: Input = idle) {
  const events: string[] = [];
  const holdFrames = Math.max(1, Math.round(seconds / DT));
  const at: [number, number, number] = [...f.foe.p];
  const pin = () => {
    if (f.foe.state !== "hitstun" && f.foe.state !== "ko") Object.assign(f.foe, { p: [...at], v: [0, 0, 0] });
  };
  for (let i = 0; i < holdFrames; i++) {
    pin();
    events.push(...step(f, DT, { ...you, attack: true }, env));
  }
  for (let i = 0; i < 12; i++) {
    pin();
    events.push(...step(f, DT, you, env));
  }
  for (let i = 0; i < 28; i++) events.push(...step(f, DT, you, env));
  return events;
}

describe("the Smash fight", () => {
  it("counts in 3-2-1, then GO", () => {
    const f = start([0, 0, 2]);
    const events: string[] = [];
    for (let t = 0; t <= INTRO + DT && f.phase === "intro"; t += DT) events.push(...step(f, DT, { ...idle, attack: true }, env));
    expect(events).toEqual(["go"]);
    expect(f.foe.pct).toBe(0);
  });

  it("jabs what's in front of you, not what's behind", () => {
    const f = fighting([0, 0, 1.2]);
    expect(swing(f, 0)).toContain("hit");
    expect(f.foe.pct).toBe(JAB.damage);
    const g = fighting([0, 0, -1.2]); // behind you
    swing(g, 0);
    expect(g.foe.pct).toBe(0);
  });

  it("holding F charges a smash: more damage and far more knockback than a jab", () => {
    const launchSpeed = (f: Fight, seconds: number) => {
      let top = 0;
      const at: [number, number, number] = [...f.foe.p];
      for (let i = 0; i < Math.max(1, Math.round(seconds / DT)); i++) {
        Object.assign(f.foe, { p: [...at], v: [0, 0, 0] });
        step(f, DT, { ...idle, attack: true }, env);
      }
      for (let i = 0; i < 20; i++) {
        step(f, DT, idle, env);
        top = Math.max(top, Math.hypot(f.foe.v[0], f.foe.v[2]));
      }
      return top;
    };
    const jab = fighting();
    const jabSpeed = launchSpeed(jab, 0);
    const smash = fighting();
    const smashSpeed = launchSpeed(smash, HOLD + CHARGE);
    expect(smash.foe.pct).toBeCloseTo(SMASH.damage * SMASH.charge!.scale);
    expect(smashSpeed).toBeGreaterThan(jabSpeed * 2);
  });

  it("launches farther the higher the damage (Smash's rule)", () => {
    expect(smashLaunch(SMASH.knockback, 120)).toBeGreaterThan(smashLaunch(SMASH.knockback, 20) * 2);
  });

  it("knocks her off the edge at high damage: she loses a stock and comes back fresh", () => {
    const f = fighting([0, 0, 1.2]);
    f.foe.pct = 110;
    const events = swing(f, HOLD + CHARGE);
    for (let t = 0; t < 4 && !events.includes("foe-ko"); t += DT) events.push(...step(f, DT, idle, env));
    expect(events).toContain("foe-ko");
    expect(f.foe.stocks).toBe(STOCKS - 1);
    for (let t = 0; t < 2; t += DT) step(f, DT, idle, env);
    expect(f.foe.pct).toBe(0);
    expect(f.foe.p).toEqual(env.respawn);
  });

  it("at low damage she survives a hit: she lands, or jumps back from off the edge", () => {
    const f = fighting([0, 0, 4]); // near the edge
    f.you.pct = 0;
    const events = swing(f, 0, { ...idle, you: [0, 0, 2.6] });
    for (let t = 0; t < 4; t += DT) events.push(...step(f, DT, { ...idle, you: [0, 0, -3] }, env));
    expect(events).not.toContain("foe-ko");
    expect(env.ground(f.foe.p[0], f.foe.p[2])).toBe("floor");
  });

  it("wins after three KOs", () => {
    const f = fighting();
    const events: string[] = [];
    for (let k = 0; k < STOCKS; k++) {
      f.foe.p = [0, 0, 1.2];
      Object.assign(f.foe, { state: "idle", t: 0, pct: 150, invulnerable: 0 });
      events.push(...swing(f, HOLD + CHARGE));
      for (let t = 0; t < 4 && f.foe.state !== "ko" && f.phase === "fight"; t += DT) events.push(...step(f, DT, idle, env));
      for (let t = 0; t < 2 && f.phase === "fight"; t += DT) step(f, DT, idle, env);
    }
    expect(events.filter((e) => e === "foe-ko")).toHaveLength(STOCKS);
    expect(f.phase).toBe("won");
  });

  it("her ink stings, her roller dash hits hard (after a windup you can read)", () => {
    const f = fighting([0, 0, 6]);
    f.foe.shotIn = 0;
    const events: string[] = [];
    for (let t = 0; t < 1.5 && !events.includes("hurt"); t += DT) events.push(...step(f, DT, idle, env));
    expect(f.you.pct).toBe(2);
    const g = fighting([0, 0, 2]);
    g.foe.dashIn = 0;
    let windupSeen = false;
    const ev: string[] = [];
    for (let t = 0; t < 2 && !ev.includes("hurt"); t += DT) {
      ev.push(...step(g, DT, idle, env));
      if (g.foe.state === "windup") windupSeen = true;
    }
    expect(windupSeen).toBe(true);
    expect(g.you.pct).toBe(9);
    expect(g.launch).not.toBeNull();
  });

  it("a roll passes through her roller dash; a shield takes it without %, and bounces her off", () => {
    const dashAt = (input: Partial<Input>) => {
      const g = fighting([0, 0, 2]);
      g.foe.dashIn = 0;
      let rolled = false;
      for (let t = 0; t < 1.2; t += DT) {
        // Roll just as the windup ends (the dash is quick).
        const roll = !rolled && g.foe.state === "windup" && g.foe.t > 0.4 && Boolean(input.dodge);
        if (roll) rolled = true;
        step(g, DT, { ...idle, ...input, dodge: roll }, env);
      }
      return g;
    };
    const rolled = dashAt({ dodge: true, dir: [1, 0] });
    expect(rolled.you.pct).toBe(0);
    const shielded = dashAt({ block: true });
    expect(shielded.you.pct).toBe(0);
    expect(shielded.me.guard).toBeLessThan(1);
    const hit = dashAt({});
    expect(hit.you.pct).toBe(9);
    expect(DODGE.iframes[1]).toBeGreaterThan(DODGE.iframes[0]);
  });

  it("you lose a stock when you fall off, and the fight when you're out", () => {
    const f = fighting();
    const events: string[] = [];
    for (let k = 0; k < STOCKS; k++) events.push(...step(f, DT, { ...idle, fell: true }, env));
    expect(events.filter((e) => e === "you-ko")).toHaveLength(STOCKS);
    expect(f.phase).toBe("lost");
  });

  it("she never walks off the stage on her own", () => {
    const f = fighting([6, 0, 4]);
    f.foe.shotIn = 0.5;
    f.foe.dashIn = 1;
    for (let t = 0; t < 30; t += DT) step(f, DT, { ...idle, you: [7.5, 0, 4.8] }, env);
    expect(f.foe.stocks).toBe(STOCKS);
  });
});
