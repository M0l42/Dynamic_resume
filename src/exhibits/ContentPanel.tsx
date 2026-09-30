import { useEffect, useRef } from "react";
import { formatRange, isDraft } from "../content/format";
import type { Localized } from "../content/schema";
import { useGame } from "../core/store";
import { STRINGS } from "../ui/strings";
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
  accent: "career" | "workshop" | "hobby" | "secret";
};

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
      {content.stack.length > 0 && <p className="panel-stack">{content.stack.join(" · ")}</p>}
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
