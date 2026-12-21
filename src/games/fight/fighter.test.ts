import { describe, expect, it } from "vitest";
import { clipOf, dodgeTurn, DODGE, fighter, GUARD, HOLD, inReach, invulnerable, motion, receive, step, striking, type Fighter, type Intent } from "./fighter";
import { FISTS } from "./kits";

const none: Intent = { attack: false, block: false, dodge: false, dir: [0, 0] };
const DT = 1 / 60;
/** Runs `seconds` of frames with the same intent; returns every event. */
function run(f: Fighter, seconds: number, intent: Partial<Intent> = {}) {
  const events: string[] = [];
  for (let t = 0; t < seconds - 1e-9; t += DT) events.push(...step(f, DT, { ...none, ...intent }));
  return events;
}
const tap = (f: Fighter) => [...run(f, 0.05, { attack: true }), ...run(f, DT)];

describe("fighter", () => {
  it("a tap swings the light attack on release, and it lands only in its active window", () => {
    const f = fighter(FISTS);
    expect(tap(f)).toContain("swing");
    expect(f.state).toMatchObject({ kind: "attack", move: "jab" });
    expect(striking(f)).toBeNull(); // still winding up
    run(f, FISTS.moves.jab!.startup);
    expect(striking(f)?.move.id).toBe("jab");
    run(f, 1);
    expect(f.state.kind).toBe("idle");
  });

  it("tapping again during a move chains the combo: jab, cross, hook", () => {
    const f = fighter(FISTS);
    const seen: string[] = [];
    tap(f);
    for (let i = 0; i < 90; i++) {
      if (f.state.kind === "attack" && seen.at(-1) !== f.state.move) seen.push(f.state.move);
      // Mash: press every 6 frames.
      step(f, DT, { ...none, attack: i % 6 < 2 });
    }
    // Mashing on after the hook starts the combo over.
    expect(seen.slice(0, 4)).toEqual(["jab", "cross", "hook", "jab"]);
  });

  it("holding charges the heavy; the longer the hold, the more charge it swings with", () => {
    const f = fighter(FISTS);
    expect(run(f, HOLD + 0.05, { attack: true })).toContain("charge");
    expect(f.state.kind).toBe("charge");
    run(f, 0.5, { attack: true });
    run(f, DT);
    expect(f.state).toMatchObject({ kind: "attack", move: "haymaker" });
    const charge = (f.state as { charge: number }).charge;
    expect(charge).toBeGreaterThan(0.4);
    expect(charge).toBeLessThan(0.7);
  });

  it("a dodge rolls the way you push (back if you don't), invulnerable for most of it", () => {
    const f = fighter(FISTS, [0, 0], [0, 1]);
    expect(step(f, DT, { ...none, dodge: true })).toContain("dodge");
    expect(motion(f)![1]).toBeLessThan(0); // back, away from the facing
    run(f, 0.1);
    expect(invulnerable(f)).toBe(true);
    const r = receive(f, [0, 1], FISTS.moves.hook!);
    expect(r.result).toBe("dodged");
    run(f, DODGE.time);
    expect(f.state.kind).toBe("idle");
    expect(invulnerable(f)).toBe(false);

    const g = fighter(FISTS);
    step(g, DT, { ...none, dodge: true, dir: [1, 0] });
    expect(motion(g)![0]).toBeGreaterThan(0);
  });

  it("a dodge pressed mid-flinch comes out as soon as the flinch ends (buffered), not much later", () => {
    const f = fighter(FISTS);
    receive(f, [0, 1], { ...FISTS.moves.jab!, hitstun: 0.1 });
    run(f, 0.02);
    step(f, DT, { ...none, dodge: true });
    expect(f.state.kind).toBe("stun");
    run(f, 0.1);
    expect(f.state.kind).toBe("dodge");
    // Too early (longer than the buffer before it's possible): dropped.
    const g = fighter(FISTS);
    receive(g, [0, 1], { ...FISTS.moves.jab!, hitstun: 0.6 });
    step(g, DT, { ...none, dodge: true });
    run(g, 0.7);
    expect(g.state.kind).toBe("idle");
  });

  it("an attack's recovery can be cancelled by a dodge, its windup can't", () => {
    const f = fighter(FISTS);
    tap(f);
    step(f, DT, { ...none, dodge: true });
    expect(f.state.kind).toBe("attack");
    f.dodgeBuffer = 0; // (that press would otherwise wait for the recovery)
    run(f, FISTS.moves.jab!.startup + FISTS.moves.jab!.active);
    step(f, DT, { ...none, dodge: true });
    expect(f.state.kind).toBe("dodge");
  });

  it("a block from the front costs guard instead of a hit; an empty guard breaks", () => {
    const f = fighter(FISTS, [0, 0], [0, 1]);
    run(f, 0.1, { block: true });
    expect(f.state.kind).toBe("block");
    const r = receive(f, [0, 1.2], FISTS.moves.cross!);
    expect(r.result).toBe("blocked");
    expect(f.guard).toBeLessThan(1);
    // From behind, the block doesn't help.
    const back = receive(f, [0, -1.2], FISTS.moves.cross!);
    expect(back.result).toBe("hit");

    const g = fighter(FISTS, [0, 0], [0, 1]);
    run(g, 0.1, { block: true });
    for (let i = 0; i < 20 && g.state.kind === "block"; i++) receive(g, [0, 1], FISTS.moves.haymaker!, 1);
    expect(g.state.kind).toBe("broken");
    run(g, GUARD.broken + DT);
    expect(g.state.kind).toBe("idle");
  });

  it("a hit stuns: no acting, no walking, the hit clip plays; a heavy knocks back", () => {
    const f = fighter(FISTS, [0, 0], [0, 1]);
    const r = receive(f, [0, 1], FISTS.moves.jab!);
    expect(r).toMatchObject({ result: "hit", damage: 3 });
    expect(r.dir[1]).toBeLessThan(0); // pushed away from the attacker
    expect(f.state.kind).toBe("stun");
    expect(tap(f)).not.toContain("swing");
    expect(motion(f)).toEqual([0, 0]);
    expect(clipOf(f)?.clip).toMatch(/^Hit_(Chest|Head)$/);
    const g = fighter(FISTS);
    receive(g, [0, 1], FISTS.moves.haymaker!, 1);
    expect(clipOf(g)?.clip).toBe("Hit_Knockback");
  });

  it("charge scales damage and knockback up to the move's scale", () => {
    const m = FISTS.moves.haymaker!;
    const low = receive(fighter(FISTS), [0, 1], m, 0);
    const high = receive(fighter(FISTS), [0, 1], m, 1);
    expect(high.damage).toBeCloseTo(low.damage * m.charge!.scale);
    expect(high.knockback).toBeCloseTo(low.knockback * m.charge!.scale);
  });

  it("reaches only in front, within the move's reach", () => {
    const f = fighter(FISTS, [0, 0], [0, 1]);
    const jab = FISTS.moves.jab!;
    expect(inReach(f, jab, [0, 1.5])).toBe(true);
    expect(inReach(f, jab, [0, 3])).toBe(false);
    expect(inReach(f, jab, [0, -1])).toBe(false);
    expect(inReach(f, jab, [1.5, 0])).toBe(false);
  });

  it("clips: an attack scrubs its clip from start to end over the move", () => {
    const f = fighter(FISTS);
    tap(f);
    const a = clipOf(f) as { clip: string; progress: number };
    expect(a.clip).toBe("Punch_Jab");
    expect(a.progress).toBeLessThan(0.2);
    run(f, 0.3);
    expect((clipOf(f) as { progress: number }).progress).toBeGreaterThan(0.6);
  });

  it("rolls the way you hold: to either side, back, or forward; the body turns into the roll", () => {
    const roll = (dir: [number, number]) => {
      const f = fighter(FISTS, [0, 0], [0, 1]); // facing +Z
      step(f, DT, { ...none, dodge: true, dir });
      run(f, 0.1);
      return { f, m: motion(f)!, turn: dodgeTurn(f)! };
    };
    const right = roll([1, 0]);
    expect(right.m[0]).toBeGreaterThan(5);
    expect(Math.abs(right.m[1])).toBeLessThan(1e-6);
    expect(right.turn).toBeCloseTo(Math.PI / 2);
    const left = roll([-1, 0]);
    expect(left.m[0]).toBeLessThan(-5);
    expect(left.turn).toBeCloseTo(-Math.PI / 2);
    expect(Math.abs(roll([0, 0]).turn)).toBeCloseTo(Math.PI); // no direction: back
    expect(roll([0, 1]).turn).toBeCloseTo(0);
    expect(dodgeTurn(fighter(FISTS))).toBeNull();
  });
});
