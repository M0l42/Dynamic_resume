import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Resume, LANGS } from "../src/content/schema";
import { renderResume, resumePath } from "../src/content/renderResume";

// Writes the static /resume pages into public/, which Vite copies verbatim into dist/ (eng review 3A).
const base = process.env.BASE_PATH ?? "/";
const resume = Resume.parse(JSON.parse(readFileSync(new URL("../src/content/resume.json", import.meta.url), "utf8")));

for (const lang of LANGS) {
  const out = new URL(`../public/${resumePath(lang)}index.html`, import.meta.url);
  mkdirSync(dirname(out.pathname), { recursive: true });
  writeFileSync(out, renderResume(resume, lang, base));
  console.log(`wrote public/${resumePath(lang)}index.html (base ${base})`);
}
