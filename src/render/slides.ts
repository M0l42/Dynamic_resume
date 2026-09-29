import type { Lang, Resume } from "../content/schema";

/**
 * DOOH slides (8A / 13A-perf): every slide is drawn once into one atlas canvas, and every
 * screen in the world samples it (screenMaterial.ts). There are no per-screen textures or
 * uploads: switching language redraws the atlas once. Content comes from resume.json, and
 * it's generic signage, not a copy of any real product UI (Cenareo decision).
 *
 * Atlas (2048 × 2048): the top half holds 4 landscape cells (1024 × 512, 2 × 2); the
 * bottom half holds 4 portrait cells (400 × 1024, the totems' own proportions). Portrait
 * screens (totems, built-in panels) show the portrait deck, everything else the landscape
 * one. Screens crop slides to their shape, so text stays centered in a safe area.
 */

export const ATLAS_SIZE = 2048;
export const SLIDES_PER_DECK = 4;
export type Deck = "landscape" | "portrait";
export const CELL = { landscape: { w: 1024, h: 512 }, portrait: { w: 400, h: 1024 } } as const;
/** Share of a cell's width that every screen shows, whatever its shape (text stays inside). */
export const SAFE_WIDTH = { landscape: 0.66, portrait: 0.84 } as const;

/** A cell's rectangle in canvas pixels (origin top-left). The shader mirrors this in UV space. */
export function cellRect(deck: Deck, index: number): { x: number; y: number; w: number; h: number } {
  const i = ((index % SLIDES_PER_DECK) + SLIDES_PER_DECK) % SLIDES_PER_DECK;
  if (deck === "landscape") return { x: (i % 2) * CELL.landscape.w, y: Math.floor(i / 2) * CELL.landscape.h, ...CELL.landscape };
  return { x: i * CELL.portrait.w, y: ATLAS_SIZE / 2, ...CELL.portrait };
}

export type Art = "none" | "one" | "mountain" | "snake" | "arrow" | "mail";
export type Slide = { kicker: string; title: string; body: string; background: [string, string]; ink: string; art: Art };

const SKY_WARM = "#F2B880";
const HOBBY = "#D6453D";
const WORKSHOP = "#C8743A";
const CREAM = "#FFF4D6";
const SLATE = "#2B303A";
const COOL = "#7FA7C9";

const TEXT = {
  en: {
    welcome: "Welcome to the valley",
    online: "Players online",
    you: "you",
    workshopKicker: "The Workshop · east side",
    workshopTitle: "Things I built for fun",
    mountainKicker: "The mountain",
    mountainTitle: "Climb to the summit",
    best: "Bouldering personal best",
    cityKicker: "The screens",
    cityTitle: "One clock, every screen",
    cityBody: "They all run in step, the way a DOOH network does.",
    readKicker: "Tip",
    readTitle: "Walk up to a sign",
    readBody: "Press E to read it",
    contactKicker: "Say hello",
    resumeKicker: "In a hurry?",
    resumeTitle: "The text resume",
    resumeBody: "Top-right corner, in one click",
  },
  fr: {
    welcome: "Bienvenue dans la vallée",
    online: "Joueurs en ligne",
    you: "vous",
    workshopKicker: "L'Atelier · côté est",
    workshopTitle: "Ce que je construis pour le plaisir",
    mountainKicker: "La montagne",
    mountainTitle: "Grimpez jusqu'au sommet",
    best: "Record perso en bloc",
    cityKicker: "Les écrans",
    cityTitle: "Une horloge, tous les écrans",
    cityBody: "Ils tournent tous en même temps, comme un réseau DOOH.",
    readKicker: "Astuce",
    readTitle: "Approchez-vous d'un panneau",
    readBody: "Appuyez sur E pour le lire",
    contactKicker: "Dites bonjour",
    resumeKicker: "Pressé ?",
    resumeTitle: "Le CV texte",
    resumeBody: "En haut à droite, en un clic",
  },
} satisfies Record<Lang, Record<string, string>>;

/** Both decks, from the resume (pure, so it's tested without a canvas). */
export function slideDecks(resume: Resume, lang: Lang): Record<Deck, Slide[]> {
  const t = TEXT[lang];
  const l = (v: { en: string; fr: string }) => v[lang];
  const workshopTitles = resume.projects
    .filter((p) => !p.course)
    .slice(0, 4)
    .map((p) => l(p.title));
  const hobby = resume.hobbies[0];
  return {
    landscape: [
      { kicker: t.welcome, title: resume.person.name, body: l(resume.person.role), background: [SKY_WARM, HOBBY], ink: CREAM, art: "none" },
      { kicker: t.online, title: "1", body: `(${t.you})`, background: [SLATE, "#3B4656"], ink: CREAM, art: "one" },
      { kicker: t.workshopKicker, title: t.workshopTitle, body: workshopTitles.join(" · "), background: [WORKSHOP, "#8A4A22"], ink: CREAM, art: "snake" },
      {
        kicker: t.mountainKicker,
        title: t.mountainTitle,
        body: hobby?.personalBest ? `${t.best}: ${hobby.personalBest}` : "",
        background: [COOL, SLATE],
        ink: CREAM,
        art: "mountain",
      },
    ],
    portrait: [
      { kicker: t.cityKicker, title: t.cityTitle, body: t.cityBody, background: [SLATE, "#1E2229"], ink: CREAM, art: "none" },
      { kicker: t.readKicker, title: t.readTitle, body: t.readBody, background: [CREAM, SKY_WARM], ink: SLATE, art: "arrow" },
      { kicker: t.contactKicker, title: resume.person.name.split(" ")[0]!, body: resume.person.email, background: [HOBBY, "#8E2A24"], ink: CREAM, art: "mail" },
      { kicker: t.resumeKicker, title: t.resumeTitle, body: t.resumeBody, background: [WORKSHOP, SKY_WARM], ink: SLATE, art: "none" },
    ],
  };
}

// --- Drawing (browser only) --------------------------------------------------------------

const FONT_DISPLAY = '"Bricolage Grotesque", system-ui, sans-serif';
const FONT_BODY = '"IBM Plex Sans", system-ui, sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, monospace';

/** Wraps text into lines that fit `maxWidth` (at most `maxLines`, last one ellipsized). */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth || !line) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = `${kept[maxLines - 1]}…`;
    return kept;
  }
  return lines;
}

/** Largest font size (px) from `start` down that fits `text` on one line in `maxWidth`. */
function fit(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, start: number, maxWidth: number): number {
  let px = start;
  for (; px > 12; px -= 2) {
    ctx.font = font(px);
    if (ctx.measureText(text).width <= maxWidth) break;
  }
  return px;
}

function drawArt(ctx: CanvasRenderingContext2D, art: Art, x: number, y: number, w: number, h: number, ink: string) {
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = ink;
  const s = Math.min(w, h);
  if (art === "mountain") {
    ctx.beginPath();
    ctx.moveTo(x + w * 0.45, y + h);
    ctx.lineTo(x + w * 0.72, y + h * 0.28);
    ctx.lineTo(x + w * 0.84, y + h * 0.5);
    ctx.lineTo(x + w * 0.92, y + h * 0.38);
    ctx.lineTo(x + w * 1.05, y + h);
    ctx.fill();
  } else if (art === "snake") {
    // Bottom-right corner, clear of the centered text.
    const c = s * 0.06;
    const ox = x + w * 0.7;
    const oy = y + h * 0.78;
    const path = [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1], [3, 2], [4, 2], [5, 2], [6, 2]];
    for (const [cx, cy] of path) ctx.fillRect(ox + cx! * c, oy + cy! * c - 2 * c, c * 0.88, c * 0.88);
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = HOBBY;
    ctx.fillRect(ox + 8 * c, oy, c * 0.88, c * 0.88);
  } else if (art === "arrow") {
    ctx.beginPath();
    ctx.moveTo(x + w * 0.5, y + h * 0.58);
    ctx.lineTo(x + w * 0.78, y + h * 0.72);
    ctx.lineTo(x + w * 0.58, y + h * 0.72);
    ctx.lineTo(x + w * 0.58, y + h * 0.9);
    ctx.lineTo(x + w * 0.42, y + h * 0.9);
    ctx.lineTo(x + w * 0.42, y + h * 0.72);
    ctx.lineTo(x + w * 0.22, y + h * 0.72);
    ctx.fill();
  } else if (art === "mail") {
    const mw = w * 0.6;
    const mh = mw * 0.62;
    const mx = x + (w - mw) / 2;
    const my = y + h * 0.62;
    ctx.fillRect(mx, my, mw, mh);
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = ink;
    ctx.lineWidth = s * 0.02;
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.lineTo(mx + mw / 2, my + mh * 0.55);
    ctx.lineTo(mx + mw, my);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSlide(ctx: CanvasRenderingContext2D, slide: Slide, deck: Deck, rect: { x: number; y: number; w: number; h: number }) {
  const { x, y, w, h } = rect;
  const gradient = ctx.createLinearGradient(x, y, x + w, y + h);
  gradient.addColorStop(0, slide.background[0]);
  gradient.addColorStop(1, slide.background[1]);
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, w, h);
  drawArt(ctx, slide.art, x, y, w, h, slide.ink);

  // Everything is centered, inside the width every screen shape keeps after cropping.
  const inner = w * SAFE_WIDTH[deck];
  const cx = x + w / 2;
  ctx.fillStyle = slide.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const landscape = deck === "landscape";

  if (slide.art === "one") {
    // "Players online: 1 (you)": the number is the slide.
    ctx.font = `600 32px ${FONT_BODY}`;
    ctx.fillText(slide.kicker.toUpperCase(), cx, y + 84);
    ctx.font = `700 280px ${FONT_DISPLAY}`;
    ctx.fillText(slide.title, cx, y + h - 110);
    ctx.font = `500 44px ${FONT_BODY}`;
    ctx.fillText(slide.body, cx, y + h - 50);
    return;
  }

  const lines: { text: string; font: string; lineHeight: number; alpha?: number }[] = [];
  const kickerFont = `600 ${landscape ? 30 : 26}px ${FONT_BODY}`;
  ctx.font = kickerFont;
  for (const line of wrap(ctx, slide.kicker.toUpperCase(), inner, 2)) lines.push({ text: line, font: kickerFont, lineHeight: 40, alpha: 0.85 });

  const display = (px: number) => `700 ${px}px ${FONT_DISPLAY}`;
  if (landscape) {
    const px = fit(ctx, slide.title, display, 88, inner);
    lines.push({ text: slide.title, font: display(px), lineHeight: px * 1.15 });
  } else {
    ctx.font = display(64);
    for (const line of wrap(ctx, slide.title, inner, 4)) lines.push({ text: line, font: display(64), lineHeight: 72 });
  }

  const bodyFont = slide.art === "mail" ? `500 ${landscape ? 30 : 22}px ${FONT_MONO}` : `400 ${landscape ? 34 : 34}px ${FONT_BODY}`;
  ctx.font = bodyFont;
  const bodyLines = wrap(ctx, slide.body, inner, landscape ? 2 : 5);
  bodyLines.forEach((line, i) => lines.push({ text: line, font: bodyFont, lineHeight: (landscape ? 44 : 46) + (i === 0 ? 18 : 0) }));

  // Vertically centered block (portrait: in the upper part, above the art).
  const total = lines.reduce((sum, l) => sum + l.lineHeight, 0);
  let cursor = landscape ? y + (h - total) / 2 : y + Math.max(80, h * 0.12);
  for (const line of lines) {
    cursor += line.lineHeight;
    ctx.font = line.font;
    ctx.globalAlpha = line.alpha ?? 1;
    ctx.fillText(line.text, cx, cursor - 10);
  }
  ctx.globalAlpha = 1;
}

/** Draws every slide into the atlas canvas (ATLAS_SIZE square). */
export function drawAtlas(ctx: CanvasRenderingContext2D, decks: Record<Deck, Slide[]>) {
  ctx.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
  (Object.keys(decks) as Deck[]).forEach((deck) => decks[deck].forEach((slide, i) => drawSlide(ctx, slide, deck, cellRect(deck, i))));
}
