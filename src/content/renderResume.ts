import { ONGOING, formatMonth, isDraft } from "./format";
import type { Lang, Localized, Resume } from "./schema";

/**
 * Renders the plain /resume page (eng review 3A): static HTML, zero JavaScript,
 * styled from DESIGN.md tokens (a single reading column, no hero, no cards, prints
 * cleanly). EN lives at <base>resume/, FR at <base>fr/resume/. Fonts are self-hosted
 * next to it (build-resume.ts copies them to <base>fonts/): no third-party requests.
 * Course projects are listed under their course; drafts (TODO) stay off the page.
 */

/** Font files build-resume.ts copies from @fontsource into public/fonts/. */
export const RESUME_FONTS = [
  { family: "Bricolage Grotesque", weight: 700, file: "bricolage-grotesque-latin-700-normal.woff2", pkg: "bricolage-grotesque" },
  { family: "IBM Plex Sans", weight: 400, file: "ibm-plex-sans-latin-400-normal.woff2", pkg: "ibm-plex-sans" },
  { family: "IBM Plex Sans", weight: 600, file: "ibm-plex-sans-latin-600-normal.woff2", pkg: "ibm-plex-sans" },
  { family: "JetBrains Mono", weight: 500, file: "jetbrains-mono-latin-500-normal.woff2", pkg: "jetbrains-mono" },
] as const;

export function resumePath(lang: Lang): string {
  return lang === "en" ? "resume/" : "fr/resume/";
}

const escapeMap: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => escapeMap[c] ?? c);
}

const UI = {
  en: {
    title: "Resume",
    career: "Career",
    studies: "Studies",
    projects: "Projects",
    hobbies: "Hobbies",
    play: "Play the 3D version",
    other: "Version française",
    best: "Personal best",
    cv: "Download CV (PDF, in French)",
    privateCode: "Code is private",
    courseProject: "Course project",
    courseProjects: "Course projects",
    playLead: "This resume is also a small 3D world you can walk, drive and climb through.",
    generated: "Generated from the same data as the 3D world.",
    live: "Live site",
  },
  fr: {
    title: "CV",
    career: "Parcours",
    studies: "Études",
    projects: "Projets",
    hobbies: "Loisirs",
    play: "Jouer la version 3D",
    other: "English version",
    best: "Record perso",
    cv: "Télécharger le CV (PDF)",
    privateCode: "Code privé",
    courseProject: "Projet de formation",
    courseProjects: "Projets de la formation",
    playLead: "Ce CV est aussi un petit monde en 3D à parcourir à pied, en voiture et en escalade.",
    generated: "Généré à partir des mêmes données que le monde en 3D.",
    live: "Site",
  },
} as const;

// DESIGN.md tokens. The resume page is a light "pale sky" sibling of the in-world slate panels.
const css = (base: string) => `
${RESUME_FONTS.map((f) => `@font-face{font-family:"${f.family}";font-weight:${f.weight};font-style:normal;font-display:swap;src:url(${base}fonts/${f.file}) format("woff2")}`).join("\n")}
:root{--bg:#EEF3F7;--ink:#2B303A;--ink-2:#4A5160;--rule:#D5DDE5;--career:#B8860B;--workshop:#C8743A;--hobby:#D6453D;--focus:#C8743A}
*{box-sizing:border-box}
html{background:var(--bg);color:var(--ink)}
body{margin:0 auto;max-width:72ch;padding:48px 16px 64px;font:16px/1.6 "IBM Plex Sans",ui-sans-serif,sans-serif}
h1,h2{font-family:"Bricolage Grotesque","IBM Plex Sans",sans-serif;font-weight:700;line-height:1.15;letter-spacing:-0.01em}
h1{font-size:2.75rem;margin:0}
h2{margin:48px 0 8px;padding-left:12px;border-left:6px solid var(--accent);font-size:1.6rem}
h3{margin:28px 0 2px;font-size:1.125rem;font-weight:600}
.role{margin:4px 0 20px;color:var(--ink-2);font-size:1.125rem}
.meta,time{font:14px/1.5 "JetBrains Mono",ui-monospace,monospace;color:var(--ink-2)}
.meta{margin:0 0 8px}
.play{margin:0 0 20px;padding:12px 16px;border-left:4px solid var(--workshop);background:#E3EBF2;border-radius:6px}
.play a{font-weight:600}
.play p{margin:0 0 4px;color:var(--ink-2)}
nav{display:flex;flex-wrap:wrap;gap:8px 16px}
.lang{float:right;font-size:14px;margin-top:8px}
a{color:var(--ink);text-underline-offset:3px;text-decoration-thickness:1px}
a:hover{text-decoration-thickness:2px}
a:visited{color:#5B4A6B}
:focus-visible{outline:2px solid var(--focus);outline-offset:2px;border-radius:2px}
::selection{background:#F2B880}
ul{padding-left:20px;margin:8px 0}
li{margin:2px 0}
p{margin:6px 0}
.stack{font:14px/1.5 "JetBrains Mono",ui-monospace,monospace;color:var(--ink-2);margin:8px 0 0}
.courses{margin:12px 0 0;padding:4px 0 0 16px;border-left:2px solid var(--rule)}
.courses h4{margin:8px 0 4px;font:600 13px/1.4 "JetBrains Mono",ui-monospace,monospace;text-transform:uppercase;letter-spacing:.04em;color:var(--ink-2)}
.courses li{margin:8px 0}
footer{margin-top:56px;padding-top:16px;border-top:1px solid var(--rule);font-size:14px;color:var(--ink-2)}
@media (max-width:480px){h1{font-size:2.1rem}.lang{float:none;display:block;margin:0 0 8px}}
@media print{
  .play,.lang,footer{display:none}
  html{background:#fff}
  body{padding:0;max-width:none;font-size:11pt}
  h2{margin-top:20pt;break-after:avoid}
  article{break-inside:avoid}
  a{color:var(--ink);text-decoration:none}
}
`;

type Section = "career" | "workshop" | "hobby";

export function renderResume(resume: Resume, lang: Lang, base: string): string {
  const t = UI[lang];
  const l = (v: Localized) => escapeHtml(v[lang]);
  const e = escapeHtml;
  const other: Lang = lang === "en" ? "fr" : "en";
  const month = (value: string) => `<time datetime="${e(value)}">${e(formatMonth(value, lang))}</time>`;
  const range = (start: string, end: string | null) => `${month(start)} – ${end ? month(end) : ONGOING[lang]}`;
  const section = (accent: Section, title: string, body: string) =>
    `<section style="--accent:var(--${accent})"><h2>${title}</h2>${body}</section>`;
  const links = (p: Resume["projects"][number]) =>
    [p.repo && `<a href="${e(p.repo)}">GitHub</a>`, p.live && `<a href="${e(p.live)}">${t.live}</a>`].filter(Boolean).join(" · ");
  const stackLine = (stack: string[], extra = "") => {
    const text = [stack.map(e).join(" · "), extra].filter(Boolean).join(" · ");
    return text ? `<p class="stack">${text}</p>` : "";
  };
  // Drafts (TODO placeholders) stay off the public page until they're written.
  const published = resume.projects.filter((p) => !isDraft(p.fact[lang]) && !p.stack.some(isDraft));

  const career = resume.career
    .map(
      (c) => `<article><h3>${l(c.role)} · ${e(c.org)}</h3>
<p class="meta">${range(c.start, c.end)}${c.location ? ` · ${e(c.location)}` : ""}</p>
<p>${l(c.fact)}</p>
${c.achievements.length ? `<ul>${c.achievements.map((a) => `<li>${l(a)}</li>`).join("")}</ul>` : ""}
${stackLine(c.stack)}</article>`,
    )
    .join("\n");

  const studies = resume.studies
    .map((st) => {
      const courseProjects = published.filter((p) => p.course === st.id);
      const courses = courseProjects.length
        ? `<div class="courses"><h4>${t.courseProjects}</h4><ul>${courseProjects
            .map((p) => `<li><strong>${l(p.title)}</strong>: ${l(p.fact)}${stackLine(p.stack, links(p))}</li>`)
            .join("")}</ul></div>`
        : "";
      return `<article><h3>${l(st.degree)} · ${e(st.school)}</h3>
<p class="meta">${range(st.start, st.end)}${st.location ? ` · ${e(st.location)}` : ""}</p>
<p>${l(st.fact)}</p>${courses}</article>`;
    })
    .join("\n");

  const projects = published
    .filter((p) => !p.course)
    .map(
      (p) => `<article><h3>${l(p.title)}</h3>${p.private ? `<p class="meta">${t.privateCode}</p>` : ""}<p>${l(p.fact)}</p>
${stackLine(p.stack, links(p))}</article>`,
    )
    .join("\n");

  const hobbies = resume.hobbies
    .map(
      (h) => `<article><h3>${l(h.name)}</h3><p>${l(h.fact)}</p>
${h.personalBest ? `<p class="meta">${t.best}: ${e(h.personalBest)}</p>` : ""}</article>`,
    )
    .join("\n");

  const { person } = resume;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(person.name)} · ${t.title}</title>
<meta name="description" content="${e(person.name)}: ${l(person.role)}">
<link rel="alternate" hreflang="${other}" href="${base}${resumePath(other)}">
<link rel="preload" href="${base}fonts/${RESUME_FONTS[0].file}" as="font" type="font/woff2" crossorigin>
<style>${css(base)}</style>
</head>
<body>
<header>
<a class="lang" href="${base}${resumePath(other)}" hreflang="${other}" lang="${other}">${t.other}</a>
<h1>${e(person.name)}</h1>
<p class="role">${l(person.role)}</p>
<div class="play"><p>${t.playLead}</p><a href="${base}">${t.play} →</a></div>
<nav>
<a href="mailto:${e(person.email)}">${e(person.email)}</a>
<a href="${e(person.links.github)}">GitHub</a>
<a href="${e(person.links.linkedin)}">LinkedIn</a>
${person.cvPdf ? `<a href="${base}${e(person.cvPdf)}" download>${t.cv}</a>` : ""}
</nav>
</header>
<main>
${section("career", t.career, career)}
${section("career", t.studies, studies)}
${section("workshop", t.projects, projects)}
${section("hobby", t.hobbies, hobbies)}
</main>
<footer>${t.generated} <a href="${base}">${t.play}</a></footer>
</body>
</html>
`;
}
