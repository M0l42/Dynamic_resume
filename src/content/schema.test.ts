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
    expect(validateContent(bad).issues).toContainEqual({ path: "career.0.start", message: "use YYYY-MM or YYYY" });
  });

  it("accepts a bare year when the month is unknown, and still orders it", () => {
    const ok = clone();
    ok.studies[0].start = "2019";
    ok.studies[0].end = "2020";
    expect(validateContent(ok).issues).toEqual([]);
    ok.studies[0].end = "2018";
    expect(validateContent(ok).issues.map((i) => i.path)).toContain("studies[0].end");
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

  it("flags a course project pointing at an unknown study, and a private project with a repo", () => {
    const bad = clone();
    const i = bad.projects.findIndex((p: { course?: string }) => p.course);
    bad.projects[i].course = "hogwarts";
    const j = bad.projects.findIndex((p: { private?: boolean }) => p.private);
    bad.projects[j].repo = "https://github.com/M0l42/secret";
    const paths = validateContent(bad).issues.map((x) => x.path);
    expect(paths).toContain(`projects[${i}].course`);
    expect(paths).toContain(`projects[${j}].repo`);
  });

  it("flags a project in an unknown theme or another course's theme, and a theme with no project", () => {
    const bad = clone();
    const i = bad.projects.findIndex((p: { theme?: string }) => p.theme);
    bad.projects[i].theme = "cooking";
    const j = bad.projects.findIndex((p: { course?: string }) => p.course === "application-developer");
    bad.projects[j].theme = "devops-ci-cd";
    bad.themes.push({ id: "empty-theme", course: "software-architect", title: { en: "Empty", fr: "Vide" }, style: "lab" });
    const paths = validateContent(bad).issues.map((x) => x.path);
    expect(paths).toContain(`projects[${i}].theme`);
    expect(paths).toContain(`projects[${j}].theme`);
    expect(paths).toContain(`themes[${bad.themes.length - 1}]`);
  });

  it("flags end before start", () => {
    const bad = clone();
    bad.studies[0].end = "2010-01";
    expect(validateContent(bad).issues.map((i) => i.path)).toContain("studies[0].end");
  });

  it("flags duplicate ids across sections", () => {
    const bad = clone();
    const taken = bad.career[0].id;
    bad.hobbies[0].id = taken;
    expect(validateContent(bad).issues).toContainEqual({
      path: "hobbies[0].id",
      message: `duplicate id "${taken}" (first used at career[0].id)`,
    });
  });

  it("flags exhibits without content, and towns are not exhibits", () => {
    const { issues } = validateContent(resume, ["snake-ai", "tetris", "cenareo-city"]);
    expect(issues.map((i) => i.path)).toEqual(["exhibits[1]", "exhibits[2]"]);
  });
});
