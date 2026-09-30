/**
 * Where the shredder & laser cutter's parts sit, in its local frame (meters from its
 * center, y from its floor): shared by its static box (world/Buildings) and its moving
 * parts (./view), so the gantry runs on the rails and the rollers sit in the slot.
 */
export function shredderLayout(w: number, d: number) {
  const bayWidth = w / 2 - 0.5;
  const bayDepth = d - 0.8;
  return {
    /** Top of the box, and the laser bay's bed (sunken a little). */
    top: 1.6,
    bed: 1.48,
    /** The bay's center x and size; the sheet fills it. */
    bayX: w / 4,
    bayWidth,
    bayDepth,
    /** The shredder slot's center x (the rollers run along z there). */
    slotX: -w / 4,
    /** A sheet point (0..1 from the homed corner) → local x, z. */
    sheet: (sx: number, sy: number): [number, number] => [w / 4 - bayWidth / 2 + sx * bayWidth, -bayDepth / 2 + sy * bayDepth],
  };
}
