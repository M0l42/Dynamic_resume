import { describe, expect, it } from "vitest";
import { DECOR, DECOR_ORDER } from "./corners";
import { PLAN } from "./plan";
import { RING, VALLEY_CENTER } from "./worldPlan";

const flat = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[2]! - b[2]!);

describe("the set-dressing corners", () => {
  it("places every piece, off the ring road and clear of signs and each other", () => {
    expect(PLAN.decor.map((d) => d.kind).sort()).toEqual([...DECOR_ORDER].sort());
    for (const d of PLAN.decor) {
      expect(Math.abs(flat(d.position, VALLEY_CENTER) - RING.radius), d.kind).toBeGreaterThan(RING.width / 2 + DECOR[d.kind].clearance);
      for (const e of PLAN.exhibits) expect(flat(d.position, e.position), `${d.kind} vs ${e.id}`).toBeGreaterThan(DECOR[d.kind].clearance);
      for (const o of PLAN.decor) if (o !== d) expect(flat(d.position, o.position)).toBeGreaterThan(DECOR[d.kind].clearance + DECOR[o.kind].clearance);
    }
  });

  it("keeps each corner together: the Philippine pieces near the CaZa buildings", () => {
    const caza = PLAN.exhibits.filter((e) => /caza|wedding/.test(e.id));
    for (const d of PLAN.decor.filter((x) => x.corner === "philippines"))
      expect(Math.min(...caza.map((e) => flat(d.position, e.position))), d.kind).toBeLessThan(36);
    const tees = PLAN.decor.filter((x) => x.corner === "teesside");
    for (const a of tees) for (const b of tees) expect(flat(a.position, b.position)).toBeLessThan(85);
  });
});
