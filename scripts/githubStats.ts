import { z } from "zod";

/**
 * GitHub stats for the listed repos (eng review 4A): stars, languages, last push. The
 * network is passed in, so the fallbacks are unit-tested (githubStats.test.ts):
 * - a repo that 404s (renamed, made private) loses only its own entry: the rest update;
 * - a rate limit or a network failure keeps the previous file whole, with a warning;
 * - a response that isn't the expected shape counts as a failure, never as data.
 */

export type RepoStats = {
  stars: number;
  /** Top languages by share of the code (0..1), largest first, at most 3. */
  languages: { name: string; share: number }[];
  /** Last push (ISO date). */
  pushedAt: string;
};
export type StatsFile = { fetchedAt: string | null; repos: Record<string, RepoStats> };

const RepoResponse = z.object({ stargazers_count: z.number().int().min(0), pushed_at: z.string() });
const LanguagesResponse = z.record(z.string(), z.number().min(0));

/** "owner/name" from a GitHub URL; null for anything else. */
export function repoSlug(url: string): string | null {
  const m = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)\/?$/.exec(url);
  return m ? `${m[1]}/${m[2]}` : null;
}

type Fetch = (url: string, init?: { headers: Record<string, string> }) => Promise<{ status: number; json: () => Promise<unknown> }>;

class RateLimited extends Error {}

export async function fetchStats(
  slugs: string[],
  opts: { fetch: Fetch; token?: string; previous: StatsFile; now?: Date },
): Promise<{ file: StatsFile; warnings: string[]; fellBack: boolean }> {
  const headers: Record<string, string> = { Accept: "application/vnd.github+json", "User-Agent": "dynamic-resume-build" };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  const warnings: string[] = [];
  const get = async (path: string): Promise<unknown | null> => {
    const res = await opts.fetch(`https://api.github.com/${path}`, { headers });
    if (res.status === 404) return null;
    if (res.status === 403 || res.status === 429) throw new RateLimited(`GitHub said ${res.status} (rate limit?) on ${path}`);
    if (res.status !== 200) throw new Error(`GitHub said ${res.status} on ${path}`);
    return res.json();
  };

  const repos: Record<string, RepoStats> = {};
  try {
    for (const slug of slugs) {
      const repo = await get(`repos/${slug}`);
      if (repo === null) {
        warnings.push(`${slug}: not found (renamed or private?); its stats are left out`);
        continue;
      }
      const langs = await get(`repos/${slug}/languages`);
      const r = RepoResponse.safeParse(repo);
      const l = LanguagesResponse.safeParse(langs ?? {});
      if (!r.success || !l.success) throw new Error(`${slug}: unexpected response shape from GitHub`);
      const total = Object.values(l.data).reduce((a, b) => a + b, 0);
      repos[slug] = {
        stars: r.data.stargazers_count,
        pushedAt: r.data.pushed_at,
        languages: Object.entries(l.data)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([name, bytes]) => ({ name, share: total ? Math.round((bytes / total) * 100) / 100 : 0 })),
      };
    }
  } catch (e) {
    // Rate limit, network down, a surprise shape: keep the committed stats, loudly.
    warnings.push(`GitHub stats not refreshed, keeping the committed ones (${opts.previous.fetchedAt ?? "never fetched"}): ${(e as Error).message}`);
    return { file: opts.previous, warnings, fellBack: true };
  }
  return { file: { fetchedAt: (opts.now ?? new Date()).toISOString(), repos }, warnings, fellBack: false };
}
