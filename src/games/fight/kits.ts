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

/**
 * Mira's wall brush (the Smash fight's opponent; unlockable later): three wide swipes that
 * fling paint; hold for an overhead slam. The sword clips show it (the brush is held like one).
 */
export const BRUSH: Kit = {
  name: "brush",
  light: "swipe",
  heavy: "slam",
  blockClip: "Idle_Shield_Loop",
  moves: {
    swipe: { id: "swipe", clip: "Sword_Regular_A", startup: 0.16, active: 0.1, recovery: 0.26, reach: 1.9, arc: 0.9, damage: 4, knockback: 2, hitstun: 0.4, lunge: 1.6, next: "backhand" },
    backhand: { id: "backhand", clip: "Sword_Regular_B", startup: 0.15, active: 0.1, recovery: 0.3, reach: 1.9, arc: 0.9, damage: 5, knockback: 2.5, hitstun: 0.45, lunge: 1.6, next: "sweep" },
    sweep: { id: "sweep", clip: "Sword_Regular_C", clipRange: [0, 0.42], startup: 0.24, active: 0.12, recovery: 0.42, reach: 2.1, arc: 1.2, damage: 7, knockback: 4.5, hitstun: 0.6, lunge: 2.2 },
    slam: { id: "slam", clip: "Sword_Attack", startup: 0.3, active: 0.12, recovery: 0.5, reach: 2.2, arc: 0.7, damage: 13, knockback: 6.5, hitstun: 0.75, heavy: true, lunge: 2.5, charge: { max: 1, scale: 1.6 } },
  },
};

/**
 * Kairo's hourblade (the rift's duelist; yours once you beat him): quick cuts, a wide finisher,
 * and a charged rend. The sword clips show it.
 */
export const BLADE: Kit = {
  name: "blade",
  light: "cut",
  heavy: "rend",
  blockClip: "Sword_Block",
  moves: {
    cut: { id: "cut", clip: "Sword_Regular_A", startup: 0.13, active: 0.1, recovery: 0.22, reach: 2.0, arc: 0.8, damage: 5, knockback: 2, hitstun: 0.38, lunge: 1.8, next: "crosscut" },
    crosscut: { id: "crosscut", clip: "Sword_Regular_B", startup: 0.13, active: 0.1, recovery: 0.26, reach: 2.0, arc: 0.85, damage: 6, knockback: 2.4, hitstun: 0.42, lunge: 1.8, next: "finisher" },
    finisher: { id: "finisher", clip: "Sword_Regular_C", clipRange: [0, 0.42], startup: 0.2, active: 0.12, recovery: 0.38, reach: 2.2, arc: 1.1, damage: 8, knockback: 4, hitstun: 0.55, lunge: 2.2 },
    rend: { id: "rend", clip: "Sword_Attack", startup: 0.28, active: 0.12, recovery: 0.48, reach: 2.3, arc: 0.7, damage: 14, knockback: 6, hitstun: 0.75, heavy: true, lunge: 2.8, charge: { max: 1, scale: 1.6 } },
  },
};
