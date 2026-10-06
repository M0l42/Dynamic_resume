import { Color, CylinderGeometry, Float32BufferAttribute, SphereGeometry, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

function painted(g: BufferGeometry, color: string): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  const c = new Color(color);
  for (const a of ["uv", "normal"]) if (out.getAttribute(a)) out.deleteAttribute(a);
  out.setAttribute("color", new Float32BufferAttribute(Array.from({ length: out.getAttribute("position").count }, () => [c.r, c.g, c.b]).flat(), 3));
  return out;
}
const BUN = "#D9923F";
const layer = (r: number, h: number, y: number, color: string) => painted(new CylinderGeometry(r, r * 0.97, h, 16).translate(0, y, 0), color);
const crown = (r: number, y: number) => painted(new SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1).translate(0, y, 0), BUN);

/**
 * The burgers up for the vote, a little over a meter wide at scale 1, as vertex-colored
 * geometry (positions and colors only, so it merges with other painted parts).
 * 0: Big Mac (three buns, two patties, cheese, lettuce). 1: Whopper (one wide bun, one big patty, tomato, lettuce).
 */
const BURGERS = [
  () => mergeGeometries([layer(0.5, 0.14, 0.07, BUN), layer(0.52, 0.12, 0.2, "#5A3A26"), layer(0.53, 0.03, 0.27, "#F2C230"), layer(0.54, 0.05, 0.31, "#6BBF59"), layer(0.5, 0.12, 0.4, BUN), layer(0.52, 0.12, 0.52, "#5A3A26"), layer(0.54, 0.05, 0.6, "#6BBF59"), crown(0.5, 0.63)]),
  () => mergeGeometries([layer(0.62, 0.14, 0.07, BUN), layer(0.66, 0.16, 0.22, "#4A2E1E"), layer(0.6, 0.06, 0.33, "#D8262B"), layer(0.66, 0.06, 0.39, "#6BBF59"), crown(0.62, 0.42)]),
];

/** A fresh copy of burger `index`, scaled and placed (each call builds its own geometry, safe to merge or dispose). */
export function burgerGeometry(index: number, scale = 1, at: [number, number, number] = [0, 0, 0]): BufferGeometry {
  return BURGERS[index % BURGERS.length]!().scale(scale, scale, scale).translate(...at);
}
