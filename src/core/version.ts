/**
 * New-version check (5A): the build writes <base>version.json with its build id and bakes
 * the same id into the app (__BUILD_ID__). If a deploy lands while someone has the world
 * open, the ids differ: we offer a reload that keeps their position, before a lazy
 * exhibit chunk from the old build 404s on them.
 */
export const BUILD_ID: string = typeof __BUILD_ID__ === "string" ? __BUILD_ID__ : "dev";

/** True when the deployed build isn't the one running (a missing or broken file never is). */
export function isStale(deployed: unknown, current = BUILD_ID): boolean {
  if (!deployed || typeof deployed !== "object") return false;
  const id = (deployed as { id?: unknown }).id;
  return typeof id === "string" && id.length > 0 && id !== current;
}

/** Fetches version.json past every cache; null in dev (no file) or offline. */
export async function fetchDeployed(url: string): Promise<unknown> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}
