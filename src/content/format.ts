import type { Lang } from "./schema";

/**
 * Shared date wording for signs, panels and /resume, so dates read the same everywhere.
 * "2025-10" becomes "Oct 2025" / "oct. 2025"; a bare year stays as it is; an open-ended
 * entry (end: null) is "ongoing", not a blank.
 */
export const ONGOING: Record<Lang, string> = { en: "ongoing", fr: "en cours" };

const MONTHS: Record<Lang, string[]> = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  fr: ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."],
};

/** "2025-10" → "Oct 2025"; "2019" → "2019". Anything else is returned untouched. */
export function formatMonth(value: string, lang: Lang): string {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return value;
  const month = MONTHS[lang][Number(match[2]) - 1];
  return month ? `${month} ${match[1]}` : value;
}

export function formatRange(start: string, end: string | null, lang: Lang): string {
  return `${formatMonth(start, lang)} – ${end ? formatMonth(end, lang) : ONGOING[lang]}`;
}

/** Content still marked TODO in resume.json: kept out of public text until it's written. */
export const isDraft = (text: string) => /\bTODO\b/.test(text);
