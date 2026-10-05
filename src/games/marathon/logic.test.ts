import { describe, expect, it } from "vitest";
import { COUNTDOWN, SONIC_LAP, init, sonicLap, step, type Input, type Vec2 } from "./logic";

const DT = 1 / 30;
const R = 80;
const at = (theta: number, r = R): Vec2 => [-r * Math.sin(theta), r * Math.cos(theta)];
const checkpoints: Vec2[] = Array.from({ length: 8 }, (_, k) => at(((k + 1) / 8) * Math.PI * 2));
const idle: Input = { you: at(0), driving: false, start: false, away: false };

function race(speed: number, radius: number) {
  const r = init();
  step(r, DT, { ...idle, start: true }, checkpoints);
  for (let t = 0; t <= COUNTDOWN + DT && r.phase === "countdown"; t += DT) step(r, DT, idle, checkpoints);
  let theta = 0;
  const events: string[] = [];
  for (let t = 0; t < 120 && r.phase === "running"; t += DT) {
    theta += (speed * DT) / radius;
    events.push(...step(r, DT, { ...idle, you: at(theta, radius) }, checkpoints));
  }
  return { r, events };
}

describe("the marathon", () => {
  it("runs a lap through the checkpoints in order, and times it", () => {
    const { r, events } = race(9, R);
    expect(events.filter((e) => e === "checkpoint")).toHaveLength(7);
    expect(events.at(-1)).toBe("finish");
    expect(r.time).toBeGreaterThan(50);
    expect(r.time).toBeLessThan(60);
  });

  it("Sonic wins against a runner down the middle; the inside line just beats him", () => {
    expect(race(9, R).r.time!).toBeGreaterThan(SONIC_LAP);
    expect(race(9, R - 7).r.time!).toBeLessThan(SONIC_LAP);
  });

  it("no shortcut: going straight to the finish doesn't finish", () => {
    const r = init();
    step(r, DT, { ...idle, start: true }, checkpoints);
    for (let t = 0; t <= COUNTDOWN + DT; t += DT) step(r, DT, idle, checkpoints);
    for (let t = 0; t < 5; t += DT) step(r, DT, { ...idle, you: checkpoints.at(-1)! }, checkpoints);
    expect(r.phase).toBe("running");
  });

  it("taking the car disqualifies you; Sonic's progress runs with the clock", () => {
    const r = init();
    step(r, DT, { ...idle, start: true }, checkpoints);
    for (let t = 0; t <= COUNTDOWN + DT; t += DT) step(r, DT, idle, checkpoints);
    for (let t = 0; t < SONIC_LAP / 2; t += DT) step(r, DT, idle, checkpoints);
    expect(sonicLap(r)).toBeCloseTo(0.5, 1);
    expect(step(r, DT, { ...idle, driving: true }, checkpoints)).toEqual(["dq"]);
  });
});
