import { create } from "zustand";

/** The avatar's customizable look; kept in this browser. Names are the meshes in public/models/avatar.glb. */
export const HAIRS = ["Hair_Short", "Hair_Buzzed", "Hair_Long", "Hair_Buns"] as const;
export const FACIAL = ["Beard_Full", "Beard_Goatee"] as const;
export type Hair = (typeof HAIRS)[number] | "none";
export type Facial = (typeof FACIAL)[number] | "none";
/** A polo (short sleeves, collar) or a long-sleeved hoodie (hood up behind the neck). */
export type Top = "polo" | "hoodie";

export type Look = {
  hair: Hair;
  hairColor: string;
  facial: Facial;
  glasses: boolean;
  glassesColor: string;
  skin: string;
  top: Top;
  topColor: string;
  trousers: string;
  shoes: string;
};

/** Close to Nathan: short dark hair, glasses, a full beard, a black polo, burgundy chinos, navy slippers. */
export const DEFAULT_LOOK: Look = {
  hair: "Hair_Short",
  hairColor: "#2A1F1A",
  facial: "Beard_Full",
  glasses: true,
  glassesColor: "#4E5E73",
  skin: "#E0B190",
  top: "polo",
  topColor: "#1E1F24",
  trousers: "#7A3A4C",
  shoes: "#2F3F63",
};

const KEY = "avatar-look-v2";
const HEX = /^#[0-9a-fA-F]{6}$/;

/** A saved look, checked field by field: anything missing or off falls back to the default. */
export function parseLook(raw: string | null): Look {
  try {
    const saved = JSON.parse(raw ?? "{}") as Partial<Record<keyof Look, unknown>>;
    const color = (v: unknown, fallback: string) => (typeof v === "string" && HEX.test(v) ? v : fallback);
    const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T | "none") => (v === "none" || (options as readonly unknown[]).includes(v) ? (v as T | "none") : fallback);
    return {
      hair: oneOf(saved.hair, HAIRS, DEFAULT_LOOK.hair),
      hairColor: color(saved.hairColor, DEFAULT_LOOK.hairColor),
      facial: oneOf(saved.facial, FACIAL, DEFAULT_LOOK.facial),
      glasses: typeof saved.glasses === "boolean" ? saved.glasses : DEFAULT_LOOK.glasses,
      glassesColor: color(saved.glassesColor, DEFAULT_LOOK.glassesColor),
      skin: color(saved.skin, DEFAULT_LOOK.skin),
      top: saved.top === "hoodie" ? "hoodie" : "polo",
      topColor: color(saved.topColor, DEFAULT_LOOK.topColor),
      trousers: color(saved.trousers, DEFAULT_LOOK.trousers),
      shoes: color(saved.shoes, DEFAULT_LOOK.shoes),
    };
  } catch {
    return DEFAULT_LOOK;
  }
}

function load(): Look {
  try {
    return parseLook(localStorage.getItem(KEY));
  } catch {
    return DEFAULT_LOOK;
  }
}

export const useLook = create<{ look: Look; setLook: (patch: Partial<Look>) => void }>((set, get) => ({
  look: load(),
  setLook: (patch) => {
    const look = { ...get().look, ...patch };
    set({ look });
    try {
      localStorage.setItem(KEY, JSON.stringify(look));
    } catch {
      /* private mode: the look just isn't remembered */
    }
  },
}));
