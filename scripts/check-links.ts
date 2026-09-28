import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

// Post-build crawl of dist/ (eng review 3A): every internal href/src must resolve to a file.
// Catches the classic GitHub Pages bug where "/resume/" works on localhost but 404s under /<repo>/.
const dist = new URL("../dist/", import.meta.url).pathname;
const base = process.env.BASE_PATH ?? "/";

function* htmlFiles(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* htmlFiles(path);
    else if (name.endsWith(".html")) yield path;
  }
}

const broken: string[] = [];
for (const file of htmlFiles(dist)) {
  const html = readFileSync(file, "utf8");
  for (const [, ref] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (!ref || /^(https?:|mailto:|#|data:)/.test(ref)) continue;
    if (!ref.startsWith(base)) {
      broken.push(`${relative(dist, file)}: "${ref}" does not start with base "${base}"`);
      continue;
    }
    let target = join(dist, decodeURIComponent(ref.slice(base.length).split(/[?#]/)[0] ?? ""));
    if (target.endsWith("/")) target = join(target, "index.html");
    if (!existsSync(target)) broken.push(`${relative(dist, file)}: "${ref}" → missing ${relative(dist, target)}`);
  }
}

if (broken.length > 0) {
  console.error(`Broken internal links:\n  ${broken.join("\n  ")}`);
  process.exit(1);
}
console.log("All internal links resolve.");
