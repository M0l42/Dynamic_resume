import { prefersReducedMotion } from "./input";

/**
 * How a hit feels (Docs/designs/fight-system.md, step 5): a few frames of hit-stop (the fight's
 * rules and the clips it scrubs hold still), a camera shake that dies away, and the time of the
 * last hit on each opponent (for its white flash). Fight views call `impact()` with their
 * step's events; they read `fightDt()` for their next step; the camera reads `shake`.
 * Reduced motion: no shake, no hit-stop.
 */
export const feel = {
  /** Seconds of hit-stop left. */
  stop: 0,
  /** Camera shake, in meters, decaying. */
  shake: 0,
  /** performance.now() of the last hit landed on the opponent, by who it was (for flashes). */
  flashAt: {} as Record<string, number>,
};

const STOP = { light: 0.045, heavy: 0.09 } as const;
const SHAKE = { light: 0.05, heavy: 0.16, hurt: 0.11, block: 0.025 } as const;

/** What a fight's events mean for the feel: `who` is the opponent the hits land on. */
export function impact(events: readonly string[], who: string) {
  const reduced = prefersReducedMotion();
  for (const e of events) {
    const kind =
      e === "hit" || e === "cut" ? "light"
      : e === "down" || e === "foe-ko" || e === "won" || e === "foe-rewind" || e === "smash-hit" ? "heavy"
      : e === "hurt" || e === "you-ko" ? "hurt"
      : e === "blocked" || e === "shielded" ? "block"
      : null;
    if (!kind) continue;
    if (kind === "light" || kind === "heavy") feel.flashAt[who] = performance.now();
    if (reduced) continue;
    if (kind === "light" || kind === "heavy") feel.stop = Math.max(feel.stop, STOP[kind]);
    feel.shake = Math.max(feel.shake, SHAKE[kind]);
  }
}

/** The fight's step for this frame: zero during hit-stop (which runs out in real time). */
export function fightDt(dt: number): number {
  if (feel.stop <= 0) return dt;
  feel.stop = Math.max(0, feel.stop - dt);
  return 0;
}

/** How bright an opponent's hit flash is now (0..1), fading over ~0.12 s. */
export const flashOf = (who: string) => {
  const at = feel.flashAt[who];
  return at === undefined ? 0 : Math.max(0, 1 - (performance.now() - at) / 120);
};
