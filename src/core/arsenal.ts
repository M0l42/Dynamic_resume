import { create } from "zustand";
import { EMPTY, equipSlot, parse, unlock, type Arsenal, type Weapon } from "../games/fight/arsenal";

const KEY = "arsenal";

function load(): Arsenal {
  try {
    return parse(localStorage.getItem(KEY));
  } catch {
    return EMPTY;
  }
}
function save(a: Arsenal) {
  try {
    localStorage.setItem(KEY, JSON.stringify(a));
  } catch {
    // Private mode or storage off: the arsenal lasts the visit.
  }
}

type ArsenalState = Arsenal & {
  /** The last weapon unlocked, for the HUD's "unlocked!" note (cleared by the HUD). */
  fresh: Weapon | null;
  unlock: (w: Weapon) => void;
  equipSlot: (n: number) => void;
  clearFresh: () => void;
};

/**
 * The arsenal (games/fight/arsenal.ts): the weapons you've unlocked and the one you hold,
 * kept in the browser so they're there next visit.
 */
export const useArsenal = create<ArsenalState>((set, get) => ({
  ...load(),
  fresh: null,
  unlock: (w) => {
    const before = get();
    const next = unlock(before, w);
    if (next === before) return;
    save(next);
    set({ ...next, fresh: w });
  },
  equipSlot: (n) => {
    const before = get();
    const next = equipSlot(before, n);
    if (next === before) return;
    save(next);
    set(next);
  },
  clearFresh: () => set({ fresh: null }),
}));
