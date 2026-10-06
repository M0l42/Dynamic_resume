/**
 * The burger joint's order (M6): pick a burger meal and extras at a till. Ordering a meal is
 * your vote (Big Mac or Whopper); extras are just food. Pure rules: no rendering.
 */
/** A till's order screen opens as an exhibit-mode panel with this prefix and the till's id. */
export const ORDER_PREFIX = "order:";

export type Choice = { index: number; name: string };
export type MenuItem = {
  id: string;
  kind: "meal" | "side" | "drink" | "special";
  /** A meal's burger: its index in the side job's vote. */
  vote?: number;
  /** The burger's name, for a meal. */
  burger?: string;
  en: string;
  fr: string;
};

const EXTRAS: MenuItem[] = [
  { id: "fries", kind: "side", en: "Fries", fr: "Frites" },
  { id: "nuggets", kind: "side", en: "Chicken nuggets", fr: "Nuggets" },
  { id: "shake", kind: "drink", en: "Milkshake", fr: "Milkshake" },
  { id: "cola", kind: "drink", en: "Cola", fr: "Cola" },
  { id: "parmo", kind: "special", en: "Chicken parmo (Teesside special)", fr: "Chicken parmo (spécialité de Teesside)" },
];

/** The menu: a meal per burger up for the vote, then the extras. */
export function menuFor(choices: readonly Choice[]): MenuItem[] {
  const meals = choices.map((c): MenuItem => ({ id: `meal-${c.index}`, kind: "meal", vote: c.index, burger: c.name, en: `${c.name} meal`, fr: `Menu ${c.name}` }));
  return [...meals, ...EXTRAS];
}

/** Adds an item to the order, or takes it off; a second meal replaces the first (one meal per order). */
export function toggleItem(selected: readonly string[], id: string, menu: readonly MenuItem[]): string[] {
  if (selected.includes(id)) return selected.filter((s) => s !== id);
  const item = menu.find((m) => m.id === id);
  if (!item) return [...selected];
  const keep = item.kind === "meal" ? selected.filter((s) => menu.find((m) => m.id === s)?.kind !== "meal") : selected;
  return [...keep, id];
}

/** The burger this order votes for (the meal's), or null without a meal. */
export function voteOf(selected: readonly string[], menu: readonly MenuItem[]): string | null {
  return menu.find((m) => m.kind === "meal" && selected.includes(m.id))?.burger ?? null;
}

/** The order can be placed once it holds something. */
export const canOrder = (selected: readonly string[]) => selected.length > 0;

/** What the tray shows: the burger's index (or none) and which extras are on it. */
export type Tray = { burger: number | null; fries: boolean; drink: boolean; nuggets: boolean; parmo: boolean };
export function trayOf(selected: readonly string[], menu: readonly MenuItem[]): Tray {
  const has = (id: string) => selected.includes(id);
  return {
    burger: menu.find((m) => m.kind === "meal" && selected.includes(m.id))?.vote ?? null,
    fries: has("fries") || selected.some((s) => s.startsWith("meal-")),
    drink: has("shake") || has("cola") || selected.some((s) => s.startsWith("meal-")),
    nuggets: has("nuggets"),
    parmo: has("parmo"),
  };
}
