import { describe, expect, it } from "vitest";
import { COUNTDOWN, HP, REWIND_BACK, init, rate, shotAt, step, type Input, type Run } from "./logic";

const DT = 1 / 60;
const C: [number, number] = [0, 0];
const idle: Input = { you: [0, 0], start: false, rewind: false, away: false };
const running = () => {
  const r = init(9);
  step(r, DT, { ...idle, start: true }, C);
  for (let t = 0; t <= COUNTDOWN + DT && r.phase === "countdown"; t += DT) step(r, DT, idle, C);
  return r;
};

describe("dodge the skillshots", () => {
  it("standing still gets you hit until you're out", () => {
    const r = running();
    const events: string[] = [];
    for (let t = 0; t < 30 && r.phase === "running"; t += DT) events.push(...step(r, DT, idle, C));
    expect(events.filter((e) => e === "hit")).toHaveLength(HP);
    expect(r.phase).toBe("over");
  });

  it("shows each shot before it fires, and fires faster as you last", () => {
    const r = running();
    for (let t = 0; t < 1.2; t += DT) step(r, DT, { ...idle, you: [50, 50] }, C);
    expect(r.shots.some((s) => s.warn > 0)).toBe(true);
    expect(rate(30)).toBeGreaterThan(rate(0) * 2);
  });

  it("dodging (moving off the line) keeps you alive", () => {
    const r = running();
    // Step sideways off each shot's path as soon as it's shown.
    let you: [number, number] = [0, 0];
    for (let t = 0; t < 8 && r.phase === "running"; t += DT) {
      const danger = r.shots.find((s) => {
        const p = shotAt(s);
        return Math.hypot(p[0] - you[0], p[1] - you[1]) < 4 + s.warn * s.speed;
      });
      if (danger) you = [you[0] - danger.dir[1] * 6 * DT, you[1] + danger.dir[0] * 6 * DT];
      step(r, DT, { ...idle, you }, C);
    }
    expect(r.hp).toBeGreaterThan(0);
  });

  it("Chronobreak sends you back 3 s and heals 1, then needs to cool down", () => {
    const r: Run = running();
    r.hp = 1;
    for (let t = 0; t < 4; t += DT) step(r, DT, { ...idle, you: [t * 2, 0] }, C);
    const ev = step(r, DT, { ...idle, you: [8, 0], rewind: true }, C);
    expect(ev).toContain("rewind");
    expect(r.rewindTo![0]).toBeCloseTo((4 - REWIND_BACK) * 2, 0);
    expect(r.hp).toBe(2);
    expect(step(r, DT, { ...idle, you: [8, 0], rewind: true }, C)).not.toContain("rewind");
  });
});

describe("then the duel", () => {
  it("lasting DUEL_AT seconds stops the skillshots and calls the duel; endDuel ends the run", async () => {
    const { DUEL_AT, endDuel, init, step } = await import("./logic");
    const r = init(3);
    step(r, 0.01, { you: [0, 0], start: true, rewind: false, away: false }, [0, 0]);
    const events: string[] = [];
    // Invulnerable throughout (as if every shot missed): just time passing.
    for (let t = 0; t < 3 + DUEL_AT + 0.5; t += 0.05) {
      r.invulnerable = 1;
      events.push(...step(r, 0.05, { you: [0, 0], start: false, rewind: false, away: false }, [0, 0]));
    }
    expect(events).toContain("duel");
    expect(r.phase).toBe("duel");
    expect(r.shots).toHaveLength(0);
    endDuel(r, true);
    expect(r.phase).toBe("over");
    expect(r.won).toBe(true);
  });
});
