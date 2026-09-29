/**
 * Picks a font size so a single line fits a sign (M1 feedback: long names overflowed).
 * Bricolage Grotesque bold averages ~0.56 em per character; `min` keeps it legible,
 * and callers let text wrap once it hits the floor.
 */
export function fitFontSize(text: string, maxWidth: number, base: number, min = base * 0.55): number {
  const perChar = 0.56;
  const fitted = maxWidth / (Math.max(text.length, 1) * perChar);
  return Math.max(min, Math.min(base, fitted));
}

/**
 * Width of a town gate's board: the standard 3.8 m, grown to fit long names
 * ("OpenClassrooms Campus" overflowed) at the gate's 0.34 m type, with 10% slack
 * for wide letters and some margin.
 */
export const GATE_FONT = 0.34;
export function gateWidth(name: string): number {
  return Math.max(3.8, name.length * 0.56 * GATE_FONT * 1.1 + 0.8);
}
