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
const yearMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "use YYYY-MM");

const Town = z.object({ id, name: text });

const CareerEntry = z.object({
  id,
  org: text,
  role: Localized,
  start: yearMonth,
  end: yearMonth.nullable(),
  location: text,
  fact: Localized,
  achievements: z.array(Localized).max(3, "panels show at most 3 achievements (D5)"),
  stack: z.array(text),
  townId: id,
});

const StudyEntry = z.object({
  id,
  school: text,
  degree: Localized,
  start: yearMonth,
  end: yearMonth.nullable(),
  location: text,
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
});

const Hobby = z.object({
  id,
  name: Localized,
  fact: Localized,
  personalBest: text.optional(),
});

export const Resume = z.object({
  person: z.object({
    name: text,
    role: Localized,
    email: z.email(),
    links: z.object({ github: z.url(), linkedin: z.url() }),
  }),
  towns: z.array(Town),
  career: z.array(CareerEntry),
  studies: z.array(StudyEntry),
  projects: z.array(Project),
  hobbies: z.array(Hobby),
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
  resume.projects.forEach((p, i) => register(p.id, `projects[${i}].id`));
  resume.hobbies.forEach((h, i) => register(h.id, `hobbies[${i}].id`));

  exhibitIds.forEach((exhibitId, i) => {
    if (!seen.has(exhibitId) || townIds.has(exhibitId)) {
      issues.push({ path: `exhibits[${i}]`, message: `exhibit "${exhibitId}" has no career, study, project or hobby entry` });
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
