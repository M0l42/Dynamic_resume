/**
 * What the privacy guard (check-privacy.ts) looks for. A French phone number is 10 digits
 * in five pairs, written with ONE consistent separator (space, dot or dash) or none:
 * "06 12 34 56 78", "06.12.34.56.78", "0612345678", "+33 6 12 34 56 78". Requiring the
 * same separator keeps dates like "02-04-2026 14:03" (Kenney's licence files) out.
 */
export const PHONE = /(?:\+33\s?|\b0)[1-9]([\s.-]?)\d{2}(?:\1\d{2}){3}\b/;
export const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
