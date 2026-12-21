import { useGame } from "./store";

/**
 * Sound effects (M6), synthesized with WebAudio: no audio files to download. The context
 * is only created after the visitor's first key or tap (browsers' autoplay rules), and
 * nothing plays while muted (the HUD's button, remembered in this browser).
 */
type Tone = { wave: OscillatorType | "noise"; from: number; to?: number; dur: number; gain?: number; delay?: number };
const SOUNDS = {
  beep: [{ wave: "square", from: 660, dur: 0.12, gain: 0.08 }],
  go: [{ wave: "square", from: 990, dur: 0.3, gain: 0.08 }],
  hit: [{ wave: "noise", from: 0, dur: 0.12, gain: 0.25 }, { wave: "sine", from: 180, to: 60, dur: 0.15, gain: 0.3 }],
  hurt: [{ wave: "sawtooth", from: 220, to: 90, dur: 0.25, gain: 0.12 }],
  swing: [{ wave: "noise", from: 0, dur: 0.08, gain: 0.08 }],
  ink: [{ wave: "triangle", from: 520, to: 300, dur: 0.1, gain: 0.06 }],
  rep: [{ wave: "triangle", from: 440, to: 660, dur: 0.12, gain: 0.12 }],
  fail: [{ wave: "square", from: 160, to: 110, dur: 0.25, gain: 0.08 }],
  checkpoint: [{ wave: "triangle", from: 784, dur: 0.1, gain: 0.12 }, { wave: "triangle", from: 1046, dur: 0.15, gain: 0.12, delay: 0.09 }],
  win: [523, 659, 784, 1046].map((f, i) => ({ wave: "triangle" as const, from: f, dur: 0.18, gain: 0.12, delay: i * 0.11 })),
  lose: [392, 330, 262].map((f, i) => ({ wave: "triangle" as const, from: f, dur: 0.25, gain: 0.12, delay: i * 0.16 })),
  rewind: [{ wave: "sine", from: 1200, to: 200, dur: 0.45, gain: 0.12 }],
  click: [{ wave: "square", from: 1200, dur: 0.04, gain: 0.05 }],
  ko: [{ wave: "noise", from: 0, dur: 0.4, gain: 0.25 }, { wave: "sine", from: 300, to: 40, dur: 0.5, gain: 0.25 }],
  // The fights (Docs/designs/fight-system.md, step 5): a heavier thump, a guard's clank, a roll's whoosh.
  heavy: [{ wave: "noise", from: 0, dur: 0.18, gain: 0.3 }, { wave: "sine", from: 140, to: 45, dur: 0.25, gain: 0.38 }],
  block: [{ wave: "square", from: 1500, to: 900, dur: 0.06, gain: 0.05 }, { wave: "triangle", from: 2400, dur: 0.12, gain: 0.04, delay: 0.01 }],
  roll: [{ wave: "noise", from: 0, dur: 0.22, gain: 0.06 }, { wave: "sine", from: 260, to: 140, dur: 0.2, gain: 0.05 }],
} satisfies Record<string, Tone[]>;
export type Sound = keyof typeof SOUNDS;

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;

/** Unlocks audio on the first gesture (call once at startup). */
export function installSfx() {
  if (typeof window === "undefined" || !("AudioContext" in window)) return;
  const unlock = () => {
    ctx ??= new AudioContext();
    void ctx.resume();
  };
  window.addEventListener("keydown", unlock, { once: true });
  window.addEventListener("pointerdown", unlock, { once: true });
}

export function play(name: Sound) {
  if (!ctx || ctx.state !== "running" || useGame.getState().muted) return;
  const now = ctx.currentTime;
  for (const tone of SOUNDS[name] as Tone[]) {
    const start = now + (tone.delay ?? 0);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(tone.gain ?? 0.1, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.dur);
    gain.connect(ctx.destination);
    let src: AudioScheduledSourceNode;
    if (tone.wave === "noise") {
      if (!noise) {
        noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      const b = ctx.createBufferSource();
      b.buffer = noise;
      src = b;
    } else {
      const o = ctx.createOscillator();
      o.type = tone.wave;
      o.frequency.setValueAtTime(tone.from, start);
      if (tone.to) o.frequency.exponentialRampToValueAtTime(tone.to, start + tone.dur);
      src = o;
    }
    src.connect(gain);
    src.start(start);
    src.stop(start + tone.dur + 0.02);
  }
}

/** Plays the sound mapped to each of a game step's events. */
export function playEvents(events: readonly string[], map: Partial<Record<string, Sound>>) {
  for (const e of events) {
    const s = map[e];
    if (s) play(s);
  }
}
