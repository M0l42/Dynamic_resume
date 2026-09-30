import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fetchStats, repoSlug, type StatsFile } from "./githubStats";

/**
 * Build step (eng review 4A): refreshes src/content/github.generated.json (stars,
 * languages, last push for every project repo on GitHub). In CI it uses the Actions
 * GITHUB_TOKEN and always fetches; locally it reuses the file while it's under 12 hours old,
 * so repeated builds don't spend the anonymous rate limit (60 requests an hour). It never
 * fails the build: on trouble it keeps the committed stats and says so (a CI annotation).
 */
const OUT = new URL("../src/content/github.generated.json", import.meta.url);
const FRESH_FOR_MS = 12 * 60 * 60 * 1000;
const ci = process.env.CI === "true";

const resume = JSON.parse(readFileSync(new URL("../src/content/resume.json", import.meta.url), "utf8")) as { projects: { repo?: string }[] };
const slugs = [...new Set(resume.projects.flatMap((p) => (p.repo ? [repoSlug(p.repo)] : [])).filter((s): s is string => s !== null))];
const previous: StatsFile = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : { fetchedAt: null, repos: {} };

const age = previous.fetchedAt ? Date.now() - Date.parse(previous.fetchedAt) : Infinity;
const covered = slugs.every((s) => s in previous.repos);
if (!ci && !process.env.FORCE && age < FRESH_FOR_MS && covered) {
  console.log(`GitHub stats are fresh (${previous.fetchedAt}); skipping the fetch (FORCE=1 to refetch).`);
} else {
  const { file, warnings, fellBack } = await fetchStats(slugs, { fetch, token: process.env.GITHUB_TOKEN, previous });
  // In CI, warnings become annotations on the run (visible without failing the deploy).
  for (const w of warnings) console.warn(ci ? `::warning title=GitHub stats::${w}` : `warning: ${w}`);
  if (!fellBack) {
    writeFileSync(OUT, JSON.stringify(file, null, 2) + "\n");
    console.log(`GitHub stats for ${Object.keys(file.repos).length}/${slugs.length} repos written (${file.fetchedAt}).`);
  }
}
