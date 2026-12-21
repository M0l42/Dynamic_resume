import { describe, expect, it } from "vitest";
import { BURST, INTRO, REACT, STOCKS, TANK, decide, foeClip, smashLaunch, start, step, type Env, type Fight, type Input } from "./logic";
import { DODGE, HOLD, fighter } from "../fight/fighter";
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
  f.foe.brain = false; // a punching bag unless a test wants her to think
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

  it("a jab slides her back on her feet; a charged smash sends her flying, and she never runs in the air", () => {
    const f = fighting([0, 0, 1.2]);
    let top = 0;
    let flinched = false;
    step(f, DT, { ...idle, attack: true }, env);
    for (let i = 0; i < 40; i++) {
      step(f, DT, idle, env);
      top = Math.max(top, f.foe.p[1]);
      if (f.foe.state === "hitstun") flinched ||= /^Hit_(Chest|Head)$/.test(foeClip(f.foe).clip);
    }
    expect(f.foe.pct).toBe(JAB.damage);
    expect(top).toBe(0);
    expect(flinched).toBe(true);

    const g = fighting([0, 0, 1.2]);
    const clips = new Set<string>();
    top = 0;
    for (let i = 0; i < 180; i++) {
      if (g.foe.pct === 0) Object.assign(g.foe, { p: [0, 0, 1.2], v: [0, 0, 0] });
      step(g, DT, { ...idle, attack: i < (HOLD + CHARGE) / DT }, env);
      top = Math.max(top, g.foe.p[1]);
      if (g.foe.v[1] !== 0) clips.add(foeClip(g.foe).clip);
    }
    expect(top).toBeGreaterThan(0.5);
    expect(clips).toContain("Hit_Knockback");
    expect(clips).not.toContain("Jog_Fwd_Loop");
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

  it("her paint shots sting, her dash hits hard (after a windup you can read)", () => {
    const f = fighting([0, 0, 4]);
    f.foe.brain = true;
    f.foe.shotIn = 0;
    const far: Input = { ...idle, you: [0, 0, -2] };
    const events: string[] = [];
    for (let t = 0; t < 1.5 && !events.includes("hurt"); t += DT) events.push(...step(f, DT, far, env));
    expect(f.you.pct).toBe(2);
    const g = fighting([0, 0, 3]);
    g.foe.brain = true;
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
      const g = fighting([0, 0, 3]);
      g.foe.brain = true;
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
  it("her paint can runs out: shots, swipes and the dash spend it; she can't shoot dry, and refills crouched", () => {
    const f = fighting([0, 0, 4]);
    f.foe.brain = true;
    f.foe.shotIn = 0;
    const far: Input = { ...idle, you: [0, 0, -3] };
    // Shooting spends paint, a burst at a time, with a pause between bursts (no spam).
    let shots = 0;
    let before = f.ink.length;
    for (let t = 0; t < 1; t += DT) {
      step(f, DT, far, env);
      if (f.ink.length > before) shots++;
      before = f.ink.length;
    }
    expect(shots).toBe(BURST.shots);
    expect(f.foe.tank).toBeLessThan(1 - TANK.shot * (BURST.shots - 0.5));
    // Dry: no shot, she goes to refill (from far enough), and the can fills back up while she crouches.
    const g = fighting([0, 0, 4]);
    Object.assign(g.foe, { brain: true, tank: 0.05, shotIn: 0 });
    const ev: string[] = [];
    for (let t = 0; t < 0.2; t += DT) ev.push(...step(g, DT, { ...idle, you: [0, 0, -3] }, env));
    expect(g.ink).toHaveLength(0);
    expect(ev).toContain("foe-refill");
    expect(g.foe.state).toBe("refill");
    expect(foeClip(g.foe).clip).toBe("Crouch_Idle_Loop");
    for (let t = 0; t < 1; t += DT) step(g, DT, { ...idle, you: [0, 0, -3] }, env);
    expect(g.foe.tank).toBeGreaterThan(0.4);
    for (let t = 0; t < 3 && g.foe.state === "refill"; t += DT) step(g, DT, { ...idle, you: [0, 0, -3] }, env);
    expect(g.foe.state).not.toBe("refill");
    expect(g.foe.tank).toBeGreaterThanOrEqual(TANK.full);
  });

  it("she decides like a fighter: reacts to your swing (after a human delay), punishes a whiff, shoots at range", () => {
    const f = fighting();
    const foe = f.foe;
    const me = fighter(FISTS);
    // Your jab coming, close: not before her reaction time, then a roll, a shield or (rarely) a trade.
    me.state = { kind: "attack", move: "jab", t: 0.02, charge: 0, hit: false, queued: false };
    foe.threat = 0;
    expect(decide(foe, me, 1.5, 0.1)).toBe("keep");
    foe.threat = REACT;
    expect(decide(foe, me, 1.5, 0.1)).toBe("roll-away");
    expect(decide(foe, me, 1.5, 0.5)).toBe("roll-side");
    expect(decide(foe, me, 1.5, 0.7)).toBe("shield");
    // Your whiffed jab's recovery: she swings.
    me.state = { kind: "attack", move: "jab", t: JAB.startup + JAB.active + 0.05, charge: 0, hit: false, queued: false };
    foe.threat = 0;
    expect(decide(foe, me, 2, 0.9)).toBe("attack");
    // At range, idle you: paint shots when ready, the dash from mid range, a refill when low.
    me.state = { kind: "idle" };
    Object.assign(foe, { shotIn: 0, dashIn: 99, tank: 1 });
    expect(decide(foe, me, 7, 0.5)).toBe("shoot");
    Object.assign(foe, { dashIn: 0 });
    expect(decide(foe, me, 3, 0.5)).toBe("dash");
    Object.assign(foe, { tank: 0.1 });
    expect(decide(foe, me, 7, 0.5)).toBe("refill");
    expect(decide(foe, me, 3, 0.5)).not.toBe("dash"); // not enough paint
  });

  it("with her brain on, she reads a charging smash (rolls or shields it), and her brush hits you when you stand there", () => {
    let read = 0;
    let hurt = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const f = start([0, 0, 1.6], seed);
      for (let t = 0; t <= INTRO + DT && f.phase === "intro"; t += DT) step(f, DT, idle, env);
      Object.assign(f.foe, { shotIn: 99, dashIn: 99, thinkIn: 99 }); // she only reacts
      for (let t = 0; t < 0.8; t += DT) {
        step(f, DT, { ...idle, attack: true }, env); // charging the smash
        const k = f.foe.fighter.state.kind;
        if (k === "dodge" || k === "block") {
          read++;
          break;
        }
      }
      const g = start([0, 0, 1.5], seed);
      for (let t = 0; t <= INTRO + DT && g.phase === "intro"; t += DT) step(g, DT, idle, env);
      Object.assign(g.foe, { shotIn: 99, dashIn: 99 });
      const events: string[] = [];
      for (let t = 0; t < 1.5; t += DT) events.push(...step(g, DT, idle, env));
      if (events.includes("hurt")) hurt++;
    }
    expect(read).toBeGreaterThanOrEqual(9); // she rarely trades instead
    expect(hurt).toBeGreaterThanOrEqual(6);
  });
});
