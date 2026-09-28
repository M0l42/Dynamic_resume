/**
 * Every internal URL goes through here (eng review 3A). The site is served from
 * /<repo>/ on GitHub Pages, so a bare "/resume/" would 404 in production.
 */
export function url(path = ""): string {
  return import.meta.env.BASE_URL + path.replace(/^\/+/, "");
}
