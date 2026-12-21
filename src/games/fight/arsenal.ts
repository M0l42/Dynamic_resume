/**
 * The arsenal (Docs/designs/fight-system.md, step 3): the weapons you've unlocked and the one
 * you hold. Fists are always there; the pistols come from beating the barrier, the brush
 * from beating Mira, the blade from the rift's duel (step 4). Keys 1-4 pick a slot.
 * Pure (9A): the store (core/arsenal.ts) keeps it and saves it in the browser.
 */

import { BRUSH, FISTS } from "./kits";
import type { Kit } from "./fighter";

export const WEAPONS = ["fists", "pistols", "brush", "blade"] as const;
export type Weapon = (typeof WEAPONS)[number];
export type Arsenal = { unlocked: Weapon[]; equipped: Weapon };

export const EMPTY: Arsenal = { unlocked: ["fists"], equipped: "fists" };

/** Number key (1-4) of a weapon. */
export const slotOf = (w: Weapon) => WEAPONS.indexOf(w) + 1;

/** Unlocks a weapon (and equips it: a new toy wants trying). Unknown or already unlocked: unchanged. */
export function unlock(a: Arsenal, w: Weapon): Arsenal {
  if (!WEAPONS.includes(w) || a.unlocked.includes(w)) return a;
  return { unlocked: WEAPONS.filter((x) => x === w || a.unlocked.includes(x)), equipped: w };
}

/** Equips the weapon in slot `n` (1-4) if it's unlocked; otherwise unchanged. */
export function equipSlot(a: Arsenal, n: number): Arsenal {
  const w = WEAPONS[n - 1];
  return w && a.unlocked.includes(w) && a.equipped !== w ? { ...a, equipped: w } : a;
}

/** Reads a saved arsenal, keeping only what makes sense (fists always, a known equipped weapon). */
export function parse(saved: string | null): Arsenal {
  try {
    const raw = JSON.parse(saved ?? "null") as Partial<Arsenal> | null;
    const unlocked = WEAPONS.filter((w) => w === "fists" || (Array.isArray(raw?.unlocked) && raw.unlocked.includes(w)));
    const equipped = raw?.equipped && unlocked.includes(raw.equipped) ? raw.equipped : "fists";
    return { unlocked, equipped };
  } catch {
    return EMPTY;
  }
}

/**
 * The melee moves a weapon gives you in a fight. The pistols shoot (their own rules where a fight
 * has them); up close you still punch. The blade borrows the brush's swings until its kit (step 4).
 */
export function kitOf(w: Weapon): Kit {
  return w === "brush" || w === "blade" ? BRUSH : FISTS;
}

/** A weapon you swing (the brush, the blade), rather than punch or shoot with. */
export const isMelee = (w: Weapon) => w === "brush" || w === "blade";
