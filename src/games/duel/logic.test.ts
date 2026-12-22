import { describe, expect, it } from "vitest";
import { FISTS } from "../fight/kits";
import { DASH, FIELD, equip, FLINCH, SHOT, FOE_HP, INTRO, REWIND, RING, YOU_HP, YOUR_REWIND, start, step, type Duel, type Input } from "./logic";

const DT = 1 / 60;
const still = (you: [number, number] = [0, 0], over: Partial<Input> = {}): Input => ({ you, facing: [0, 1], attack: false, block: false, dodge: false, dir: [0, 0], rewind: false, away: false, ...over });
function run(d: Duel, seconds: number, input: (d: Duel) => Input) {
  const events: string[] = [];
  for (let t = 0; t < seconds; t += DT) events.push(...step(d, DT, input(d)));
  return events;
}
/** A duel already past its intro, his AI off: he does only what a test tells him. */
function fight(foeAt: [number, number] = [0, 6]): Duel {
  const d = start(foeAt, [0, 0], FISTS, { seed: 3 });
  d.foe.brain = false;
  run(d, INTRO + DT, () => still());
  return d;
}

describe("the rift's duel with Kairo", () => {
  it("steps in, then GO; walking off gives up", () => {
    const d = start([0, 6], [0, 0], FISTS);
    expect(run(d, INTRO + 0.05, () => still())).toContain("go");
    expect(d.phase).toBe("fight");
    expect(step(d, DT, still([0, 0], { away: true }))).toEqual(["gave-up"]);
  });

  it("his ring hits you on the way out and again on the way back; a roll lets it by", () => {
    const d = fight();
    d.foe.action = { kind: "throw", t: 0 };
    const events = run(d, RING.windup + 1.6, () => still());
    expect(events.filter((e) => e === "hurt")).toHaveLength(2);
    expect(d.youHp).toBe(YOU_HP - 2 * RING.damage);
    expect(d.foe.ring).toBeNull(); // back in his hand

    const e = fight();
    e.foe.action = { kind: "throw", t: 0 };
    // Roll just as it arrives (it reaches you after the windup and ~6 m of flight).
    let rolled = false;
    const ev = run(e, RING.windup + 0.5, (x) => {
      const near = x.foe.ring && !x.foe.ring.back && Math.hypot(x.foe.ring.pos[0], x.foe.ring.pos[1]) < 2.2;
      const go = Boolean(near) && !rolled;
      if (go) rolled = true;
      return still([0, 0], { dodge: go, dir: [1, 0] });
    });
    expect(ev).not.toContain("hurt");
  });

  it("his dash-strike winds up, then goes through where you stood", () => {
    const d = fight([0, 6]);
    d.foe.action = { kind: "windup", t: 0, dir: [0, -1] };
    const events = run(d, DASH.windup + DASH.time + 0.05, () => still());
    expect(events).toContain("dash");
    expect(d.youHp).toBe(YOU_HP - DASH.damage);
    expect(d.moveYou === null || d.moveYou[1] < 0).toBe(true);
  });

  it("his field slows you once it's live, not before, and not outside it", () => {
    const d = fight();
    d.foe.field = { at: [0, 0], delay: FIELD.delay, left: FIELD.time };
    step(d, DT, still());
    expect(d.slowed).toBe(false);
    run(d, FIELD.delay, () => still());
    expect(d.slowed).toBe(true);
    step(d, DT, still([FIELD.radius + 1, 0]));
    expect(d.slowed).toBe(false);
  });

  it("your hits take his HP; knocked out once, he rewinds with some back; twice, you win", () => {
    const d = fight([0, 1.2]);
    let events: string[] = [];
    // Jab after jab, facing him, until it's over.
    for (let k = 0; k < 400 && d.phase === "fight"; k++) {
      events.push(...run(d, 0.05, () => still([0, 0], { attack: true })));
      events.push(...run(d, 0.3, () => still()));
      if (d.foe.action.kind === "rewind") {
        events.push(...run(d, REWIND.time + 0.05, () => still()));
        d.foe.f.pos = [0, 1.2];
      }
      d.foe.f.state = { kind: "idle" };
    }
    expect(events.filter((e) => e === "hit").length).toBeGreaterThan(10);
    expect(events).toContain("foe-rewind");
    expect(events).toContain("won");
    expect(d.foe.rewound).toBe(true);
    void FOE_HP;
  });

  it("your R takes you back 3 s with some HP, then waits", () => {
    const d = fight([0, 20]);
    run(d, 1, () => still([0, 0]));
    d.youHp = 50;
    run(d, 3.2, (x) => still([x.clock, 0]));
    const ev = step(d, DT, still([5, 0], { rewind: true }));
    expect(ev).toContain("rewind");
    expect(d.youHp).toBe(50 + YOUR_REWIND.heal);
    expect(d.moveYou![0]).toBeLessThan(3);
    expect(step(d, DT, still([5, 0], { rewind: true }))).not.toContain("rewind");
  });

  it("with his AI on, he fights back: you lose standing still", () => {
    const d = start([0, 8], [0, 0], FISTS, { seed: 11 });
    const events = run(d, 60, () => still());
    expect(events).toContain("lost");
    expect(events.some((e) => e === "throw" || e === "dash" || e === "swing")).toBe(true);
  });

  it("up close he doesn't stun-lock you: he pauses between cuts, and backs off after a chain", () => {
    // Stand still right in front of him, AI on: you're free most of the time, never stuck for long.
    for (const seed of [11, 5, 23]) {
      const d = start([0, 1.6], [0, 0], FISTS, { seed });
      let stunned = 0;
      let longest = 0;
      let total = 0;
      let t = 0;
      for (; t < 15 && d.phase !== "lost"; t += DT) {
        step(d, DT, still());
        stunned = d.me.state.kind === "stun" ? stunned + DT : 0;
        if (stunned > 0) total += DT;
        longest = Math.max(longest, stunned);
      }
      expect(longest).toBeLessThan(1.5);
      expect(total / t).toBeLessThan(0.3);
    }
  });

  it("his blade only makes you flinch; his field is the stun, when he steps into it with you inside", () => {
    const d = fight([0, 1.4]);
    d.foe.f.state = { kind: "attack", move: "cut", t: 0, charge: 0, hit: false, queued: false };
    run(d, 0.3, () => still());
    expect(d.youHp).toBeLessThan(YOU_HP);
    expect(d.me.state.kind === "stun" ? d.me.state.dur : 0).toBeLessThanOrEqual(FLINCH);

    // A live field under you, him outside it: slowed, not stunned.
    const e = fight([0, 6]);
    e.foe.field = { at: [0, 0], delay: 0, left: 3 };
    step(e, DT, still());
    expect(e.slowed).toBe(true);
    expect(e.me.state.kind).not.toBe("stun");
    // He steps in: it bursts, and you're stunned.
    e.foe.f.pos = [0, 2];
    const ev = step(e, DT, still());
    expect(ev).toEqual(expect.arrayContaining(["burst", "stunned"]));
    expect(e.me.state.kind).toBe("stun");
    expect(e.foe.field).toBeNull();

    // Out of it by the time he steps in: it bursts on nobody.
    const g = fight([0, 6]);
    g.foe.field = { at: [0, 4], delay: 0, left: 3 };
    g.foe.f.pos = [0, 5];
    const ev2 = step(g, DT, still());
    expect(ev2).toContain("burst");
    expect(g.me.state.kind).not.toBe("stun");
  });

  it("with the pistols, F shoots: the shots fly to him and take his HP; a roll lets them by", () => {
    const d = start([0, 6], [0, 0], FISTS, { seed: 3, ranged: true });
    d.foe.brain = false;
    run(d, INTRO + DT, () => still());
    const ev = run(d, 1, () => still([0, 0], { attack: true }));
    expect(ev).toContain("shoot");
    expect(ev).not.toContain("swing");
    expect(d.foe.hp).toBeLessThan(FOE_HP);
    expect((FOE_HP - d.foe.hp) % SHOT.damage).toBe(0);

    const e = start([0, 6], [0, 0], FISTS, { seed: 3, ranged: true });
    e.foe.brain = false;
    run(e, INTRO + DT, () => still());
    step(e, DT, still([0, 0], { attack: true }));
    e.foe.f.state = { kind: "dodge", t: 0.05, dir: [1, 0] };
    e.foe.f.dodgeIn = 9;
    run(e, 0.15, () => still());
    expect(e.foe.hp).toBe(FOE_HP);
  });
  it("switching to the pistols mid-duel: F shoots from then on", () => {
    const d = fight([0, 6]);
    expect(run(d, 0.5, () => still([0, 0], { attack: true }))).not.toContain("shoot");
    equip(d, FISTS, true);
    run(d, 0.6, () => still());
    expect(run(d, 0.5, () => still([0, 0], { attack: true }))).toContain("shoot");
  });
});
