import { create } from "zustand";
import type { Lang } from "../content/schema";
import type { Tray } from "../games/restaurant/logic";
import { initialMode, transition, type Anchor, type Mode, type ModeEvent } from "./modeMachine";

/** What the player can interact with right now (drives the context prompt and the action key). */
export type Nearby = "car" | `pitch:${string}` | `exhibit:${string}` | `toy:${string}` | null;

export const nearbyExhibitId = (n: Nearby) => (n?.startsWith("exhibit:") ? n.slice("exhibit:".length) : null);
export const nearbyPitchId = (n: Nearby) => (n?.startsWith("pitch:") ? n.slice("pitch:".length) : null);
export const nearbyToyId = (n: Nearby) => (n?.startsWith("toy:") ? n.slice("toy:".length) : null);

export type FightHud = {
  round: number;
  playerHp: number;
  maxHp: number;
  /** Each barrier's HP, 0..1 (0: down). */
  barriers: number[];
  result: "won" | "lost" | "gave-up" | null;
};

export type ParkourHud = { phase: "idle" | "running" | "done" | "fell"; t: number; time: number | null; best: number | null; improved: boolean };
export type GymHud = { station: "bench" | "pullup" | "squat" | "treadmill"; /** A treadmill run: speed (km/h), meters run, seconds left. */ run?: { kmh: number; m: number; left: number }; phase: "idle" | "lifting" | "done"; reps: number; fails: number; cursor: number; zone: number; kg: number; best: number | null; improved: boolean };
/** The rift's duel (games/duel): its phase, both HP bars, your R, the intro's seconds left. */
export type DuelHud = { phase: "intro" | "fight" | "won" | "lost" | "gave-up"; you: number; youMax: number; foe: number; foeMax: number; rewindIn: number; intro: number; slowed: boolean };
export type RiftHud = { phase: "idle" | "countdown" | "running" | "duel" | "over"; t: number; hp: number; rewindIn: number; best: number | null; improved: boolean; duel?: DuelHud; won?: boolean | null };
export type MarathonHud = { phase: "idle" | "countdown" | "running" | "done" | "dq"; t: number; next: number; total: number; time: number | null; best: number | null; improved: boolean };
export type SmashHud = {
  phase: "intro" | "fight" | "won" | "lost" | "gave-up";
  countdown: number;
  you: { pct: number; stocks: number };
  /** Hers, with her paint can (0..1) and whether she's crouched refilling it. */
  foe: { pct: number; stocks: number; paint: number; refilling: boolean };
};
export type ClimbNote =
  | { kind: "sent"; grade: string; seconds: number; best: number; improved: boolean }
  | { kind: "fell"; grade: string };
export type GauntletHud = { attention: number; stones: number; locked: number; charged: boolean; recharge: number };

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
  /** Sound effects off (core/sfx), remembered in this browser. */
  muted: boolean;
  toggleMuted: () => void;
  /** Which toys (M3 set pieces: the snake, the life grid) are switched on, by id. */
  toys: Readonly<Record<string, boolean>>;
  toggleToy: (id: string) => void;
  setToy: (id: string, on: boolean) => void;
  /**
   * The barrier fight's HUD (a secret, games/barrier): your HP and each barrier's, while it
   * lasts; then how it ended, until the banner fades. `wins` counts this visit's victories.
   */
  fight: FightHud | null;
  fightWins: number;
  /** The gauntlet's HUD while you wear it (a secret, games/gauntlet), and a count of snaps (each flashes the screen). */
  gauntlet: GauntletHud | null;
  snaps: number;
  /** What just happened on a graded boulder (the bloc park): sent (time, best) or fell. Fades on its own. */
  climbNote: ClimbNote | null;
  setClimbNote: (note: ClimbNote | null) => void;
  /** The parkour course's HUD (games/parkour): the clock, your best. */
  parkour: ParkourHud | null;
  setParkour: (p: ParkourHud | null) => void;
  /** The gym's HUD (games/gym): the meter, kg, reps, fails, your best. */
  gym: GymHud | null;
  setGym: (g: GymHud | null) => void;
  /** Your burger vote (the burger joint), kept in this browser. */
  vote: string | null;
  setVote: (v: string) => void;
  /** The trays on the burger joint's counter, by till (this visit), and the ticket you just got (fades on its own). */
  trays: Readonly<Record<string, Tray>>;
  orders: number;
  /** The tray in your hands (picked up at a till), if any. */
  carrying: Tray | null;
  /** Pick up the tray waiting at a till; set the carried tray down on a table; finish a meal at a table; bin the carried tray. */
  pickUpTray: (spot: string) => void;
  setDownTray: (spot: string) => void;
  finishTray: (spot: string) => void;
  binTray: () => void;
  orderNote: { number: number; text: string } | null;
  /** Place an order at a till: its tray appears on the counter, and a meal's burger is your vote. */
  placeOrder: (till: string, tray: Tray, vote: string | null, text: string) => void;
  setOrderNote: (note: { number: number; text: string } | null) => void;
  /** Dodge the skillshots' HUD (games/rift): time lasted, HP, Chronobreak's cooldown, your best. */
  rift: RiftHud | null;
  setRift: (r: RiftHud | null) => void;
  /** The marathon's HUD (games/marathon): clock, checkpoints, your best. */
  marathon: MarathonHud | null;
  setMarathon: (m: MarathonHud | null) => void;
  /** The Smash fight's HUD (games/smash): the countdown, your % and stocks, hers. */
  smash: SmashHud | null;
  setSmash: (smash: SmashHud | null) => void;
  /** The avatar's fight clips (their own files): loaded the first time a fight comes near, then kept. */
  fightClips: boolean;
  wantFightClips: () => void;
  /** The shredder & laser cutter's state, for its prompt (games/shredder). */
  shredder: { phase: string; sheets: number } | null;
  setShredder: (shredder: { phase: string; sheets: number } | null) => void;
  setGauntlet: (gauntlet: GauntletHud | null) => void;
  addSnap: () => void;
  setFight: (fight: FightHud | null) => void;
  winFight: () => void;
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
  muted: (() => {
    try {
      return localStorage.getItem("muted") === "1";
    } catch {
      return false;
    }
  })(),
  toggleMuted() {
    const muted = !get().muted;
    try {
      localStorage.setItem("muted", muted ? "1" : "0");
    } catch {
      // Non-persistent is fine.
    }
    set({ muted });
  },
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
  toys: {},
  toggleToy: (id) => set((s) => ({ toys: { ...s.toys, [id]: !s.toys[id] } })),
  setToy: (id, on) => Boolean(get().toys[id]) !== on && set((s) => ({ toys: { ...s.toys, [id]: on } })),
  fight: null,
  fightWins: 0,
  setFight: (fight) => set({ fight }),
  winFight: () => set((s) => ({ fightWins: s.fightWins + 1 })),
  gauntlet: null,
  snaps: 0,
  shredder: null,
  climbNote: null,
  smash: null,
  marathon: null,
  rift: null,
  gym: null,
  parkour: null,
  setParkour: (parkour) => set({ parkour }),
  setGym: (gym) => set({ gym }),
  vote: (() => {
    try {
      return localStorage.getItem("burger-vote");
    } catch {
      return null;
    }
  })(),
  setVote(vote) {
    try {
      localStorage.setItem("burger-vote", vote);
    } catch {
      // Non-persistent is fine.
    }
    set({ vote });
  },
  trays: {},
  orders: 0,
  carrying: null,
  pickUpTray(spot) {
    const tray = get().trays[spot];
    if (!tray || get().carrying) return;
    const { [spot]: _taken, ...rest } = get().trays;
    set({ trays: rest, carrying: tray });
  },
  setDownTray(spot) {
    const { carrying, trays } = get();
    if (carrying && !trays[spot]) set({ trays: { ...trays, [spot]: carrying }, carrying: null });
  },
  finishTray(spot) {
    const { [spot]: _eaten, ...rest } = get().trays;
    set({ trays: rest });
  },
  binTray: () => set({ carrying: null }),
  orderNote: null,
  placeOrder(till, tray, vote, text) {
    if (vote) get().setVote(vote);
    set((s) => ({ trays: { ...s.trays, [till]: tray }, orders: s.orders + 1, orderNote: { number: s.orders + 1, text } }));
  },
  setOrderNote: (orderNote) => set({ orderNote }),
  setRift: (rift) => set({ rift }),
  setMarathon: (marathon) => set({ marathon }),
  setSmash: (smash) => set({ smash }),
  fightClips: false,
  wantFightClips: () => {
    if (!get().fightClips) set({ fightClips: true });
  },
  setClimbNote: (climbNote) => set({ climbNote }),
  setShredder: (shredder) => set({ shredder }),
  setGauntlet: (gauntlet) => set({ gauntlet }),
  addSnap: () => set((s) => ({ snaps: s.snaps + 1 })),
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
