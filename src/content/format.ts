import type { Lang } from "./schema";

/**
 * Shared date wording for signs, panels and /resume, so "ongoing" reads the same
 * everywhere. An open-ended entry (end: null) is ongoing, not a blank.
 */
export const ONGOING: Record<Lang, string> = { en: "ongoing", fr: "en cours" };

export function formatRange(start: string, end: string | null, lang: Lang): string {
  return `${start} – ${end ?? ONGOING[lang]}`;
}
