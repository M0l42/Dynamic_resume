import { describe, expect, it } from "vitest";
import resume from "./resume.json" with { type: "json" };
import { validateContent } from "./schema";

const clone = () => structuredClone(resume) as Record<string, any>;

describe("validateContent", () => {
  it("accepts the committed resume.json", () => {
    const { issues } = validateContent(resume);
    expect(issues).toEqual([]);
  });

  it("names the exact path of a malformed date", () => {
    const bad = clone();
    bad.career[0].start = "2021/01";
    expect(validateContent(bad).issues).toContainEqual({ path: "career.0.start", message: "use YYYY-MM" });
  });

  it("requires both languages", () => {
    const bad = clone();
    delete bad.career[0].fact.fr;
    expect(validateContent(bad).issues.map((i) => i.path)).toContain("career.0.fact.fr");
  });

  it("caps achievements at 3", () => {
    const bad = clone();
    bad.career[0].achievements = Array(4).fill({ en: "a", fr: "a" });
    expect(validateContent(bad).issues.map((i) => i.path)).toContain("career.0.achievements");
  });

  it("flags unknown towns", () => {
    const bad = clone();
    bad.career[0].townId = "atlantis";
    expect(validateContent(bad).issues).toContainEqual({ path: "career[0].townId", message: 'unknown town "atlantis"' });
  });

  it("flags end before start", () => {
    const bad = clone();
    bad.studies[0].end = "2010-01";
    expect(validateContent(bad).issues.map((i) => i.path)).toContain("studies[0].end");
  });

  it("flags duplicate ids across sections", () => {
    const bad = clone();
    bad.hobbies[0].id = "cenareo";
    expect(validateContent(bad).issues).toContainEqual({
      path: "hobbies[0].id",
      message: 'duplicate id "cenareo" (first used at career[0].id)',
    });
  });

  it("flags exhibits without content, and towns are not exhibits", () => {
    const { issues } = validateContent(resume, ["snake-ai", "tetris", "cenareo-city"]);
    expect(issues.map((i) => i.path)).toEqual(["exhibits[1]", "exhibits[2]"]);
  });
});
