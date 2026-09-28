import type { Lang } from "../content/schema";

// World register (D14): short, warm, a little witty. Prompts ≤ 3 words where possible.
export const STRINGS = {
  en: {
    resume: "Resume",
    contact: "Contact",
    switchLang: "FR",
    switchLangLabel: "Passer en français",
    skip: "Skip to text resume",
    moveKeys: "move · turn",
    moveTouch: "Stick: up to walk, sideways to turn",
    drive: "Drive",
    climb: "Climb",
    exitCar: "Exit car",
    drop: "Drop",
    back: "Back",
    driveHelp: "throttle · steer · reset",
    climbHelpKeys: "Arrows pick holds · or click the glowing ones",
    climbHelpTouch: "Tap the glowing holds",
    topped: "Topped out in",
    gas: "Gas",
    brake: "Brake",
    canvasLabel: "Interactive 3D world. The same content is available as a text resume.",
  },
  fr: {
    resume: "CV",
    contact: "Contact",
    switchLang: "EN",
    switchLangLabel: "Switch to English",
    skip: "Aller au CV texte",
    moveKeys: "avancer · tourner",
    moveTouch: "Joystick : haut pour marcher, côtés pour tourner",
    drive: "Conduire",
    climb: "Grimper",
    exitCar: "Sortir",
    drop: "Descendre",
    back: "Retour",
    driveHelp: "gaz · direction · reset",
    climbHelpKeys: "Flèches pour choisir · ou clique les prises qui brillent",
    climbHelpTouch: "Touche les prises qui brillent",
    topped: "Sommet atteint en",
    gas: "Gaz",
    brake: "Frein",
    canvasLabel: "Monde 3D interactif. Le même contenu existe en CV texte.",
  },
} satisfies Record<Lang, Record<string, string>>;

export type Strings = (typeof STRINGS)["en"];
