import { z } from "zod";

/**
 * Content schema (eng review 7A). This file is the single source of both the TS
 * types and runtime validation for resume.json. Every visible string exists in
 * both languages (pre-M0 decision: FR + EN).
 */

export const LANGS = ["en", "fr"] as const;
export type Lang = (typeof LANGS)[number];

const text = z.string().trim().min(1);
export const Localized = z.object({ en: text, fr: text });
export type Localized = z.infer<typeof Localized>;

const id = z.string().regex(/^[a-z0-9-]+$/, "ids are kebab-case: a-z, 0-9, -");
// YYYY-MM, or just YYYY when only the year is known (never invent a month).
// Both compare correctly as strings: "2019" < "2019-05" < "2020".
const yearMonth = z.string().regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/, "use YYYY-MM or YYYY");

const Town = z.object({ id, name: text });

/** How a building looks in the world (blockout props now, final art in M2+). */
export const BUILDING_STYLES = ["office", "shop", "cafe", "lab", "garage", "school", "tower", "chapel"] as const;
export const BuildingStyle = z.enum(BUILDING_STYLES);
export type BuildingStyle = z.infer<typeof BuildingStyle>;

/**
 * A "place": one facet of a job, as its own building next to the job's main building
 * (a Security HQ, a Mentoring Café…). World-only decoration of real achievements;
 * /resume already lists them as bullet points.
 */
const Place = z.object({ id, style: BuildingStyle, label: Localized, text: Localized });

const CareerEntry = z.object({
  id,
  org: text,
  role: Localized,
  start: yearMonth,
  end: yearMonth.nullable(),
  location: text.optional(),
  fact: Localized,
  achievements: z.array(Localized).max(3, "panels show at most 3 achievements (D5)"),
  stack: z.array(text),
  townId: id,
  places: z.array(Place).max(3, "at most 3 places per job, so a town stays readable").optional(),
});

const StudyEntry = z.object({
  id,
  school: text,
  degree: Localized,
  start: yearMonth,
  end: yearMonth.nullable(),
  /** Omitted for online programs. */
  location: text.optional(),
  fact: Localized,
  townId: id,
});

const Project = z.object({
  id,
  title: Localized,
  fact: Localized,
  stack: z.array(text),
  repo: z.url().optional(),
  live: z.url().optional(),
  /** Closed-source: no repo link, the panel says the code is private. */
  private: z.boolean().optional(),
  /** What stands for it in the world: a building (default), or a set piece. */
  display: z.enum(["building", "snake", "life", "book", "shredder"]).optional(),
  /** Footage (paths under public/, best format first): a button by the building plays it on every screen in the world. */
  video: z.array(z.string().regex(/^media\/[\w.-]+\.(webm|mp4)$/)).min(1).optional(),
  /** A website's full-page capture (under public/): its building's screens and its panel show the site. */
  screenshot: z.string().regex(/^media\/[\w.-]+\.(webp|png|jpg)$/).optional(),
  /** Tucked in a back row behind the workshop, down a footpath, instead of by the road. */
  offRoad: z.boolean().optional(),
  /** A course project: its building stands in that study's town (in its back row) instead of the workshop. */
  course: id.optional(),
  /** A course project grouped with others: they share one building (the theme's), and its panel lists them all. */
  theme: id.optional(),
  style: BuildingStyle.optional(),
});

/**
 * A theme groups a course's projects into one building (Architecture & design, DevOps...),
 * so a long course doesn't line the road with a building per project.
 */
const Theme = z.object({ id, course: id, title: Localized, style: BuildingStyle });

/**
 * Easter egg: hidden off-road in the world, never listed on /resume. `near` is the town
 * it hides behind; without it, it hides on the far side of the valley.
 */
/** `game`: the secret comes with something to play (games/barrier: the high school 3D game's enemy; games/gauntlet: the mind-controlled hand). */
const Secret = z.object({ id, title: Localized, fact: Localized, near: id.optional(), game: z.enum(["barrier", "gauntlet"]).optional() });

/**
 * A side job: part of the journey but not the resume (never listed on /resume). It
 * stands by the road just before the town of the career entry named in `before`.
 */
const SideJob = z.object({ id, title: Localized, subtitle: Localized, fact: Localized, before: id, vote: z.array(text).length(2).optional() });

const Hobby = z.object({
  id,
  name: Localized,
  fact: Localized,
  personalBest: text.optional(),
  /** Where its sign stands: on the trail (default), or up on the mountain shelf's arena (where its game is). */
  at: z.enum(["trail", "arena"]).optional(),
});

export const Resume = z.object({
  person: z.object({
    name: text,
    role: Localized,
    email: z.email(),
    /** A PDF in public/ offered as a download on /resume. */
    cvPdf: z.string().regex(/^[\w.-]+\.pdf$/, "a file name in public/, e.g. CV.pdf").optional(),
    links: z.object({ github: z.url(), linkedin: z.url() }),
  }),
  towns: z.array(Town),
  career: z.array(CareerEntry),
  studies: z.array(StudyEntry),
  projects: z.array(Project),
  themes: z.array(Theme).optional(),
  hobbies: z.array(Hobby),
  secrets: z.array(Secret).optional(),
  sideJobs: z.array(SideJob).optional(),
});
export type Resume = z.infer<typeof Resume>;

export type ContentIssue = { path: string; message: string };

/**
 * Checks Zod can't express: ids unique across the file, references resolve,
 * date ranges are ordered, and every exhibit in the world points at real content.
 */
export function crossCheck(resume: Resume, exhibitIds: readonly string[] = []): ContentIssue[] {
  const issues: ContentIssue[] = [];
  const seen = new Map<string, string>();
  const register = (value: string, path: string) => {
    const first = seen.get(value);
    if (first) issues.push({ path, message: `duplicate id "${value}" (first used at ${first})` });
    else seen.set(value, path);
  };

  resume.towns.forEach((t, i) => register(t.id, `towns[${i}].id`));
  const townIds = new Set(resume.towns.map((t) => t.id));

  const dated = [
    ...resume.career.map((e, i) => ({ e, path: `career[${i}]` })),
    ...resume.studies.map((e, i) => ({ e, path: `studies[${i}]` })),
  ];
  for (const { e, path } of dated) {
    register(e.id, `${path}.id`);
    if (!townIds.has(e.townId)) issues.push({ path: `${path}.townId`, message: `unknown town "${e.townId}"` });
    if (e.end !== null && e.end < e.start) issues.push({ path: `${path}.end`, message: `ends (${e.end}) before it starts (${e.start})` });
  }
  resume.career.forEach((c, i) => c.places?.forEach((p, j) => register(p.id, `career[${i}].places[${j}].id`)));
  const studyIds = new Set(resume.studies.map((st) => st.id));
  resume.themes?.forEach((th, i) => {
    register(th.id, `themes[${i}].id`);
    if (!studyIds.has(th.course)) issues.push({ path: `themes[${i}].course`, message: `unknown study "${th.course}"` });
    if (!resume.projects.some((p) => p.theme === th.id)) issues.push({ path: `themes[${i}]`, message: `theme "${th.id}" has no project` });
  });
  resume.projects.forEach((p, i) => {
    register(p.id, `projects[${i}].id`);
    if (p.course && !studyIds.has(p.course)) issues.push({ path: `projects[${i}].course`, message: `unknown study "${p.course}"` });
    if (p.theme) {
      const theme = resume.themes?.find((th) => th.id === p.theme);
      if (!theme) issues.push({ path: `projects[${i}].theme`, message: `unknown theme "${p.theme}"` });
      else if (theme.course !== p.course) issues.push({ path: `projects[${i}].theme`, message: `theme "${p.theme}" belongs to "${theme.course}", not "${p.course ?? "(no course)"}"` });
    }
    if (p.private && p.repo) issues.push({ path: `projects[${i}].repo`, message: "a private project can't link its repo" });
  });
  resume.hobbies.forEach((h, i) => register(h.id, `hobbies[${i}].id`));
  resume.secrets?.forEach((s, i) => {
    register(s.id, `secrets[${i}].id`);
    if (s.near && !townIds.has(s.near)) issues.push({ path: `secrets[${i}].near`, message: `unknown town "${s.near}"` });
  });

  const careerIds = new Set(resume.career.map((c) => c.id));
  resume.sideJobs?.forEach((j, i) => {
    register(j.id, `sideJobs[${i}].id`);
    if (!careerIds.has(j.before)) issues.push({ path: `sideJobs[${i}].before`, message: `unknown career entry "${j.before}"` });
  });

  exhibitIds.forEach((exhibitId, i) => {
    if (!seen.has(exhibitId) || townIds.has(exhibitId)) {
      issues.push({ path: `exhibits[${i}]`, message: `exhibit "${exhibitId}" has no matching entry in resume.json` });
    }
  });

  return issues;
}

/** Parse + cross-check. Returns every problem with its JSON path instead of throwing on the first. */
export function validateContent(raw: unknown, exhibitIds: readonly string[] = []): { resume?: Resume; issues: ContentIssue[] } {
  const parsed = Resume.safeParse(raw);
  if (!parsed.success) {
    return {
      issues: parsed.error.issues.map((i) => ({ path: i.path.join(".") || "(root)", message: i.message })),
    };
  }
  return { resume: parsed.data, issues: crossCheck(parsed.data, exhibitIds) };
}
