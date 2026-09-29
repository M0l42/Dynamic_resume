import { ONGOING } from "./format";
import type { Lang, Localized, Resume } from "./schema";

/**
 * Renders the plain /resume page (eng review 3A): static HTML, zero JavaScript,
 * styled from DESIGN.md tokens. EN lives at <base>resume/, FR at <base>fr/resume/.
 */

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
  },
} as const;

// DESIGN.md tokens. The resume page is a light "pale sky" sibling of the in-world slate panels.
const CSS = `
:root{--bg:#EEF3F7;--ink:#2B303A;--ink-2:#4A5160;--career:#B8860B;--workshop:#C8743A;--hobby:#D6453D;--focus:#C8743A}
*{box-sizing:border-box}
html{background:var(--bg);color:var(--ink)}
body{margin:0 auto;max-width:72ch;padding:48px 16px;font:16px/1.6 "IBM Plex Sans",ui-sans-serif,sans-serif}
h1,h2{font-family:"Bricolage Grotesque","IBM Plex Sans",sans-serif;line-height:1.15}
h1{font-size:2.5rem;margin:0}
h2{margin:48px 0 12px;padding-left:12px;border-left:6px solid var(--accent)}
h3{margin:24px 0 4px;font-size:1.125rem}
.role{margin:4px 0 16px;color:var(--ink-2)}
.meta,time{font:14px/1.5 "JetBrains Mono",ui-monospace,monospace;color:var(--ink-2)}
nav{display:flex;flex-wrap:wrap;gap:16px}
a{color:var(--ink);text-underline-offset:3px}
a:visited{color:#5B4A6B}
:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
::selection{background:#F2B880}
ul{padding-left:20px}
.stack{font:14px "JetBrains Mono",ui-monospace,monospace;color:var(--ink-2)}
@media print{nav .play{display:none}body{padding:0}}
`;

type Section = "career" | "workshop" | "hobby";

export function renderResume(resume: Resume, lang: Lang, base: string): string {
  const t = UI[lang];
  const l = (v: Localized) => escapeHtml(v[lang]);
  const e = escapeHtml;
  const other: Lang = lang === "en" ? "fr" : "en";
  const range = (start: string, end: string | null) =>
    `<time datetime="${e(start)}">${e(start)}</time> – ${end ? `<time datetime="${e(end)}">${e(end)}</time>` : ONGOING[lang]}`;
  const section = (accent: Section, title: string, body: string) =>
    `<section style="--accent:var(--${accent})"><h2>${title}</h2>${body}</section>`;

  const career = resume.career
    .map(
      (c) => `<article><h3>${l(c.role)} · ${e(c.org)}</h3>
<p class="meta">${range(c.start, c.end)}${c.location ? ` · ${e(c.location)}` : ""}</p>
<p>${l(c.fact)}</p>
${c.achievements.length ? `<ul>${c.achievements.map((a) => `<li>${l(a)}</li>`).join("")}</ul>` : ""}
<p class="stack">${c.stack.map(e).join(" · ")}</p></article>`,
    )
    .join("\n");

  const studies = resume.studies
    .map(
      (s) => `<article><h3>${l(s.degree)} · ${e(s.school)}</h3>
<p class="meta">${range(s.start, s.end)}${s.location ? ` · ${e(s.location)}` : ""}</p>
<p>${l(s.fact)}</p></article>`,
    )
    .join("\n");

  const projects = resume.projects
    .map((p) => {
      const links = [p.repo && `<a href="${e(p.repo)}">GitHub</a>`, p.live && `<a href="${e(p.live)}">Live</a>`]
        .filter(Boolean)
        .join(" · ");
      const course = resume.studies.find((st) => st.id === p.course);
      const meta = [course && `${t.courseProject} · ${l(course.degree)} · ${e(course.school)}`, p.private && t.privateCode].filter(Boolean).join(" · ");
      return `<article><h3>${l(p.title)}</h3>${meta ? `<p class="meta">${meta}</p>` : ""}<p>${l(p.fact)}</p>
<p class="stack">${p.stack.map(e).join(" · ")}${links ? ` · ${links}` : ""}</p></article>`;
    })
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
<style>${CSS}</style>
</head>
<body>
<header>
<h1>${e(person.name)}</h1>
<p class="role">${l(person.role)}</p>
<nav>
<a href="mailto:${e(person.email)}">${e(person.email)}</a>
<a href="${e(person.links.github)}">GitHub</a>
<a href="${e(person.links.linkedin)}">LinkedIn</a>
${person.cvPdf ? `<a href="${base}${e(person.cvPdf)}" download>${t.cv}</a>` : ""}
<a class="play" href="${base}">${t.play}</a>
<a href="${base}${resumePath(other)}" hreflang="${other}" lang="${other}">${t.other}</a>
</nav>
</header>
<main>
${section("career", t.career, career)}
${section("career", t.studies, studies)}
${section("workshop", t.projects, projects)}
${section("hobby", t.hobbies, hobbies)}
</main>
</body>
</html>
`;
}
