import { BOULDER_PITCHES } from "./boulders";
import type { Pitch } from "./climbing";
import { MOUNTAIN_PITCHES } from "./mountain";

/** Every climbable pitch in the world: the bouldering wall, the mountain, the practice boulders. */
export const PITCHES: Pitch[] = [...MOUNTAIN_PITCHES, ...BOULDER_PITCHES];
export const pitchById = new Map(PITCHES.map((p) => [p.id, p]));
