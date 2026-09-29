import { describe, expect, it } from "vitest";
import raw from "../content/resume.json" with { type: "json" };
import { Resume } from "../content/schema";
import { ATLAS_SIZE, SLIDES_PER_DECK, cellRect, slideDecks, type Deck } from "./slides";

const resume = Resume.parse(raw);

describe("DOOH slide atlas", () => {
  it("tiles the atlas with cells that don't overlap and stay inside it", () => {
    const rects = (["landscape", "portrait"] as Deck[]).flatMap((deck) => Array.from({ length: SLIDES_PER_DECK }, (_, i) => cellRect(deck, i)));
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(ATLAS_SIZE);
      expect(r.y + r.h).toBeLessThanOrEqual(ATLAS_SIZE);
    }
    rects.forEach((a, i) =>
      rects.slice(i + 1).forEach((b) => {
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlap).toBe(false);
      }),
    );
    // Landscape slides are wide, portrait ones tall (the shader picks a deck by screen shape).
    expect(cellRect("landscape", 0).w / cellRect("landscape", 0).h).toBe(2);
    expect(cellRect("portrait", 0).w / cellRect("portrait", 0).h).toBeCloseTo(0.39, 2); // a totem's shape
  });

  it("wraps slide indexes around the deck", () => {
    expect(cellRect("landscape", 5)).toEqual(cellRect("landscape", 1));
    expect(cellRect("portrait", -1)).toEqual(cellRect("portrait", 3));
  });

  it("fills both decks in both languages, from the resume", () => {
    for (const lang of ["en", "fr"] as const) {
      const decks = slideDecks(resume, lang);
      expect(decks.landscape).toHaveLength(SLIDES_PER_DECK);
      expect(decks.portrait).toHaveLength(SLIDES_PER_DECK);
      for (const slide of [...decks.landscape, ...decks.portrait]) {
        expect(slide.title.length, slide.kicker).toBeGreaterThan(0);
        expect(slide.kicker.length).toBeGreaterThan(0);
      }
      const all = JSON.stringify(decks);
      expect(all).toContain(resume.person.name);
      expect(all).toContain(resume.person.role[lang]);
      expect(all).toContain(resume.person.email);
    }
    expect(JSON.stringify(slideDecks(resume, "fr"))).not.toEqual(JSON.stringify(slideDecks(resume, "en")));
  });
});
