import { useEffect, useRef } from "react";
import { formatRange, isDraft } from "../content/format";
import type { Localized } from "../content/schema";
import { useGame } from "../core/store";
import { STRINGS } from "../ui/strings";
import github from "../content/github.generated.json";
import { resume } from "../world/plan";
import type { ExhibitComponentProps } from "./registry";

/**
 * The exhibit panel (D5): one layout for every exhibit, in a fixed reading order:
 * role · org → dates → one-line fact → up to 3 achievements → stack → links → Back.
 * HTML, not 3D text: sharp on phones, selectable, and readable by screen readers (D12).
 */

type Content = {
  heading: string;
  meta?: string;
  fact: string;
  bullets: string[];
  stack: string[];
  links: { label: string; href: string }[];
  /** A website's capture, shown under the fact (linked to the live site when there is one). */
  image?: { src: string; alt: string; href?: string };
  /** The repo's GitHub stats line (stars, top languages, last push), from the build's fetch. */
  stats?: string;
  /** The project's footage (best format first), played muted in the panel. */
  video?: string[];
  /** A theme's projects, one short section each (a theme building holds several course projects). */
  sections?: Section[];
  accent: "career" | "workshop" | "hobby" | "secret";
};

/** One project inside a theme's panel. */
type Section = { heading: string; fact: string; stack: string[]; stats?: string; links: { label: string; href: string }[] };

/** "★ 3 · Python 70% · JavaScript 20% · last push Mar 2024", from src/content/github.generated.json. */
function repoStats(repo: string | undefined, lang: "en" | "fr"): string | null {
  const slug = repo && /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+?)\/?$/.exec(repo)?.[1];
  const s = slug ? (github.repos as Record<string, { stars: number; pushedAt: string; languages: { name: string; share: number }[] }>)[slug] : undefined;
  if (!s) return null;
  const langs = s.languages.filter((l) => l.share >= 0.05).map((l) => `${l.name} ${Math.round(l.share * 100)}%`);
  const pushed = new Date(s.pushedAt).toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { month: "short", year: "numeric" });
  return [`★ ${s.stars}`, ...langs, `${STRINGS[lang].lastPush} ${pushed}`].join(" · ");
}

function contentFor(id: string, lang: "en" | "fr"): Content | null {
  const t = STRINGS[lang];
  const l = (v: Localized) => v[lang];
  const range = (start: string, end: string | null, location?: string) =>
    `${formatRange(start, end, lang)}${location ? ` · ${location}` : ""}`;

  const job = resume.career.find((c) => c.id === id);
  if (job) {
    return {
      heading: `${l(job.role)} · ${job.org}`,
      meta: range(job.start, job.end, job.location),
      fact: l(job.fact),
      bullets: job.achievements.map(l),
      stack: job.stack,
      links: [],
      accent: "career",
    };
  }
  for (const c of resume.career) {
    const place = c.places?.find((p) => p.id === id);
    if (place) {
      return {
        heading: l(place.label),
        meta: `${c.org} · ${l(c.role)}`,
        fact: l(place.text),
        bullets: [],
        stack: [],
        links: [],
        accent: "career",
      };
    }
  }
  const sideJob = resume.sideJobs?.find((j) => j.id === id);
  if (sideJob) {
    return { heading: l(sideJob.title), meta: l(sideJob.subtitle), fact: l(sideJob.fact), bullets: [], stack: [], links: [], accent: "career" };
  }
  const secret = resume.secrets?.find((s) => s.id === id);
  if (secret) {
    return {
      heading: l(secret.title),
      meta: t.secretFound,
      fact: l(secret.fact),
      bullets: [],
      stack: [],
      links: [],
      accent: "secret",
    };
  }
  const study = resume.studies.find((s) => s.id === id);
  if (study) {
    return {
      heading: `${l(study.degree)} · ${study.school}`,
      meta: range(study.start, study.end, study.location),
      fact: l(study.fact),
      bullets: [],
      stack: [],
      links: [],
      accent: "career",
    };
  }
  const theme = resume.themes?.find((th) => th.id === id);
  if (theme) {
    const course = resume.studies.find((st) => st.id === theme.course);
    const projects = resume.projects.filter((p) => p.theme === theme.id && !isDraft(l(p.fact)));
    return {
      heading: l(theme.title),
      meta: course ? `${t.courseProjects} · ${l(course.degree)} · ${course.school}` : undefined,
      fact: course ? l(course.fact) : "",
      bullets: [],
      stack: [],
      links: [],
      sections: projects.map((p) => ({
        heading: l(p.title),
        fact: l(p.fact),
        stack: p.stack.filter((item) => !isDraft(item)),
        ...(repoStats(p.repo, lang) ? { stats: repoStats(p.repo, lang)! } : {}),
        links: [...(p.repo ? [{ label: t.code, href: p.repo }] : []), ...(p.live ? [{ label: t.live, href: p.live }] : [])],
      })),
      accent: "workshop",
    };
  }
  const project = resume.projects.find((p) => p.id === id);
  if (project) {
    const course = resume.studies.find((st) => st.id === project.course);
    const meta = [course && `${t.courseProject} · ${l(course.degree)} · ${course.school}`, project.private && t.privateCode].filter(Boolean).join(" · ");
    return {
      heading: l(project.title),
      meta: meta || undefined,
      // A draft (TODO placeholder in resume.json) never shows its placeholder to visitors.
      fact: isDraft(l(project.fact)) ? t.soon : l(project.fact),
      bullets: [],
      stack: project.stack.filter((item) => !isDraft(item)),
      links: [
        ...(project.repo ? [{ label: t.code, href: project.repo }] : []),
        ...(project.live ? [{ label: t.live, href: project.live }] : []),
      ],
      ...(project.video ? { video: project.video } : {}),
      ...(repoStats(project.repo, lang) ? { stats: repoStats(project.repo, lang)! } : {}),
      ...(project.screenshot
        ? { image: { src: import.meta.env.BASE_URL + project.screenshot, alt: `${t.screenshotOf} ${l(project.title)}`, href: project.live } }
        : {}),
      accent: "workshop",
    };
  }
  const hobby = resume.hobbies.find((h) => h.id === id);
  if (hobby) {
    return {
      heading: l(hobby.name),
      meta: hobby.personalBest ? `${t.best}: ${hobby.personalBest}` : undefined,
      fact: l(hobby.fact),
      bullets: [],
      stack: [],
      links: [],
      accent: "hobby",
    };
  }
  return null;
}

export default function ContentPanel({ id, onExit }: ExhibitComponentProps) {
  const lang = useGame((s) => s.lang);
  const t = STRINGS[lang];
  const content = contentFor(id, lang);
  const dialog = useRef<HTMLDivElement>(null);

  // Focus moves into the dialog on open and back to where it was on close (D12).
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.focus();
    return () => previous?.focus?.();
  }, []);

  // Keep Tab inside the dialog while it's open.
  const trapTab = (e: React.KeyboardEvent) => {
    if (e.key !== "Tab" || !dialog.current) return;
    const focusable = dialog.current.querySelectorAll<HTMLElement>("a[href], button");
    if (focusable.length === 0) return;
    const first = focusable[0]!;
    const last = focusable[focusable.length - 1]!;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  if (!content) throw new Error(`No content for exhibit "${id}"`);
  return (
    <div
      ref={dialog}
      className={`panel panel-${content.accent}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="panel-heading"
      tabIndex={-1}
      onKeyDown={trapTab}
    >
      <h2 id="panel-heading" className="panel-heading">{content.heading}</h2>
      {content.meta && <p className="panel-meta">{content.meta}</p>}
      <p className="panel-fact">{content.fact}</p>
      {content.video && (
        // Muted, looping, no autoplay: the visitor starts it. Nothing loads until they do.
        <video className="panel-video" controls muted loop playsInline preload="none" aria-label={`${t.footage} · ${content.heading}`}>
          {content.video.map((src) => (
            <source key={src} src={import.meta.env.BASE_URL + src} type={src.endsWith(".webm") ? "video/webm" : "video/mp4"} />
          ))}
        </video>
      )}
      {content.image &&
        (content.image.href ? (
          <a className="panel-shot" href={content.image.href} target="_blank" rel="noopener noreferrer">
            <img src={content.image.src} alt={content.image.alt} loading="lazy" />
          </a>
        ) : (
          <span className="panel-shot">
            <img src={content.image.src} alt={content.image.alt} loading="lazy" />
          </span>
        ))}
      {content.bullets.length > 0 && (
        <ul className="panel-bullets">
          {content.bullets.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      )}
      {content.sections?.map((sec) => (
        <section key={sec.heading} className="panel-section">
          <h3 className="panel-section-heading">{sec.heading}</h3>
          <p className="panel-section-fact">{sec.fact}</p>
          {sec.stack.length > 0 && <p className="panel-stack">{sec.stack.join(" · ")}</p>}
          {sec.stats && <p className="panel-stats">{sec.stats}</p>}
          {sec.links.length > 0 && (
            <p className="panel-section-links">
              {sec.links.map((link) => (
                <a key={link.href} href={link.href} target="_blank" rel="noopener noreferrer">
                  {link.label} ↗
                </a>
              ))}
            </p>
          )}
        </section>
      ))}
      {content.stack.length > 0 && <p className="panel-stack">{content.stack.join(" · ")}</p>}
      {content.stats && <p className="panel-stats">{content.stats}</p>}
      <div className="panel-actions">
        {content.links.map((link) => (
          <a key={link.href} href={link.href} target="_blank" rel="noopener noreferrer">
            {link.label} ↗
          </a>
        ))}
        <button type="button" onClick={onExit}>
          <kbd>Esc</kbd> {t.back}
        </button>
      </div>
    </div>
  );
}
