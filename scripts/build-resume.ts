import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Resume, LANGS } from "../src/content/schema";
import { RESUME_FONTS, renderResume, resumePath } from "../src/content/renderResume";

// Writes the static /resume pages into public/, which Vite copies verbatim into dist/ (eng review 3A).
const base = process.env.BASE_PATH ?? "/";
const resume = Resume.parse(JSON.parse(readFileSync(new URL("../src/content/resume.json", import.meta.url), "utf8")));

for (const lang of LANGS) {
  const out = new URL(`../public/${resumePath(lang)}index.html`, import.meta.url);
  mkdirSync(dirname(out.pathname), { recursive: true });
  writeFileSync(out, renderResume(resume, lang, base));
  console.log(`wrote public/${resumePath(lang)}index.html (base ${base})`);
}

// Self-hosted fonts for the static page (the 3D app bundles its own through Vite).
mkdirSync(new URL("../public/fonts/", import.meta.url), { recursive: true });
for (const font of RESUME_FONTS) {
  copyFileSync(
    new URL(`../node_modules/@fontsource/${font.pkg}/files/${font.file}`, import.meta.url),
    new URL(`../public/fonts/${font.file}`, import.meta.url),
  );
}
console.log(`copied ${RESUME_FONTS.length} fonts to public/fonts/`);
