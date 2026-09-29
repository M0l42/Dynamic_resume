import { create } from "zustand";
import type { Lang } from "../content/schema";
import { initialMode, transition, type Anchor, type Mode, type ModeEvent } from "./modeMachine";

/** What the player can interact with right now (drives the context prompt and the action key). */
export type Nearby = "car" | `pitch:${string}` | `exhibit:${string}` | null;

export const nearbyExhibitId = (n: Nearby) => (n?.startsWith("exhibit:") ? n.slice("exhibit:".length) : null);
export const nearbyPitchId = (n: Nearby) => (n?.startsWith("pitch:") ? n.slice("pitch:".length) : null);

type GameState = {
  mode: Mode;
  /** Where the next mounted body spawns; consumed once by the controller that mounts (D19). */
  pendingAnchor: Anchor | null;
  nearby: Nearby;
  lang: Lang;
  /** The browser dropped the WebGL context (6A); physics pauses and a resume card shows. */
  contextLost: boolean;
  setContextLost: (lost: boolean) => void;
  /** Spawn hint fades once the visitor has moved (D8). */
  hasMoved: boolean;
  /** Controls hint shows on the first entry into each mode only (D8). */
  seenModes: ReadonlySet<Mode["kind"]>;
  dispatch: (event: ModeEvent) => boolean;
  setNearby: (nearby: Nearby) => void;
  setLang: (lang: Lang) => void;
  markMoved: () => void;
  takeAnchor: () => Anchor | null;
};

function initialLang(): Lang {
  if (typeof navigator === "undefined") return "en";
  try {
    const saved = localStorage.getItem("lang");
    if (saved === "en" || saved === "fr") return saved;
  } catch {
    // Storage can be blocked (private mode); fall back to the browser language.
  }
  return navigator.language.toLowerCase().startsWith("fr") ? "fr" : "en";
}

export const useGame = create<GameState>((set, get) => ({
  mode: initialMode,
  pendingAnchor: null,
  nearby: null,
  lang: initialLang(),
  contextLost: false,
  setContextLost: (contextLost) => set({ contextLost }),
  hasMoved: false,
  seenModes: new Set(["walk"]),
  dispatch(event) {
    const next = transition(get().mode, event);
    if (!next) return false;
    set((s) => ({
      mode: next.mode,
      pendingAnchor: next.anchor ?? s.pendingAnchor,
      nearby: null,
    }));
    return true;
  },
  setNearby: (nearby) => get().nearby !== nearby && set({ nearby }),
  setLang(lang) {
    try {
      localStorage.setItem("lang", lang);
    } catch {
      // Non-persistent is fine.
    }
    document.documentElement.lang = lang;
    set({ lang });
  },
  markMoved: () => !get().hasMoved && set({ hasMoved: true }),
  takeAnchor() {
    const anchor = get().pendingAnchor;
    if (anchor) set({ pendingAnchor: null });
    return anchor;
  },
}));

/** Marks a mode as seen once its first-entry hint has been shown. */
export function markModeSeen(kind: Mode["kind"]) {
  const seen = useGame.getState().seenModes;
  if (!seen.has(kind)) useGame.setState({ seenModes: new Set([...seen, kind]) });
}
