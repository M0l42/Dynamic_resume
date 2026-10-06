import { create } from "zustand";

/** The avatar's customizable look; kept in this browser. Hairstyles are the mesh names in public/models/avatar.glb. */
export const HAIRS = ["Hair_SimpleParted", "Hair_Buzzed", "Hair_Beard", "Hair_Long", "Hair_Buns"] as const;
export type Hair = (typeof HAIRS)[number] | "none";
export type Skin = "light" | "dark";

export type Look = {
  hair: Hair;
  /** Multiplies the hair texture ("#FFFFFF" leaves the texture as drawn: pale). */
  hairTint: string;
  skin: Skin;
  hoodie: string;
  trousers: string;
  shoes: string;
};

export const DEFAULT_LOOK: Look = {
  hair: "Hair_SimpleParted",
  hairTint: "#5A4030",
  skin: "light",
  hoodie: "#3E5C76",
  trousers: "#2B303A",
  shoes: "#E8E4DC",
};

const KEY = "avatar-look";
const HEX = /^#[0-9a-fA-F]{6}$/;

/** A saved look, checked field by field: anything missing or off falls back to the default. */
export function parseLook(raw: string | null): Look {
  try {
    const saved = JSON.parse(raw ?? "{}") as Partial<Record<keyof Look, unknown>>;
    const color = (v: unknown, fallback: string) => (typeof v === "string" && HEX.test(v) ? v : fallback);
    return {
      hair: saved.hair === "none" || (HAIRS as readonly unknown[]).includes(saved.hair) ? (saved.hair as Hair) : DEFAULT_LOOK.hair,
      hairTint: color(saved.hairTint, DEFAULT_LOOK.hairTint),
      skin: saved.skin === "dark" ? "dark" : "light",
      hoodie: color(saved.hoodie, DEFAULT_LOOK.hoodie),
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
