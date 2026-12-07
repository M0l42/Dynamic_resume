import type { Kit } from "./fighter";

/**
 * Move sets (Docs/designs/fight-system.md). Timings are seconds; each clip is scrubbed over
 * its move, so a move's length sets the clip's speed. Tune by playing.
 */

/** Bare hands: jab, cross, hook; hold for a charged haymaker. */
export const FISTS: Kit = {
  name: "fists",
  light: "jab",
  heavy: "haymaker",
  blockClip: "Idle_Shield_Loop",
  moves: {
    jab: { id: "jab", clip: "Punch_Jab", startup: 0.12, active: 0.08, recovery: 0.2, reach: 1.5, arc: 0.6, damage: 3, knockback: 1.5, hitstun: 0.35, lunge: 1.5, next: "cross" },
    cross: { id: "cross", clip: "Punch_Cross", startup: 0.13, active: 0.08, recovery: 0.24, reach: 1.6, arc: 0.6, damage: 4, knockback: 2, hitstun: 0.4, lunge: 1.8, next: "hook" },
    hook: { id: "hook", clip: "Melee_Hook", startup: 0.16, active: 0.1, recovery: 0.34, reach: 1.6, arc: 0.9, damage: 6, knockback: 4, hitstun: 0.55, lunge: 2 },
    haymaker: { id: "haymaker", clip: "Melee_Hook", startup: 0.2, active: 0.1, recovery: 0.45, reach: 1.8, arc: 0.8, damage: 12, knockback: 6, hitstun: 0.7, heavy: true, lunge: 3.5, charge: { max: 1, scale: 1.7 } },
  },
};
