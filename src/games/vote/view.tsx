import { useEffect, useRef } from "react";
import { Color, CylinderGeometry, Float32BufferAttribute, MeshStandardMaterial, SphereGeometry, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useGame } from "../../core/store";
import { play } from "../../core/sfx";
import { NearOnly } from "../../world/NearOnly";
import type { Toy } from "../../world/worldPlan";

function painted(g: BufferGeometry, color: string): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  const c = new Color(color);
  if (out.getAttribute("uv")) out.deleteAttribute("uv");
  if (out.getAttribute("normal")) out.deleteAttribute("normal");
  out.setAttribute("color", new Float32BufferAttribute(Array.from({ length: out.getAttribute("position").count }, () => [c.r, c.g, c.b]).flat(), 3));
  return out;
}
const BUN = "#D9923F";
const layer = (r: number, h: number, y: number, color: string) => painted(new CylinderGeometry(r, r * 0.97, h, 16).translate(0, y, 0), color);
const crown = (r: number, y: number) => painted(new SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1).translate(0, y, 0), BUN);
/** Big Mac: three buns, two patties, cheese, lettuce. Whopper: one wide bun, one big patty, tomato, lettuce. */
const BURGERS = [
  mergeGeometries([layer(0.5, 0.14, 0.07, BUN), layer(0.52, 0.12, 0.2, "#5A3A26"), layer(0.53, 0.03, 0.27, "#F2C230"), layer(0.54, 0.05, 0.31, "#6BBF59"), layer(0.5, 0.12, 0.4, BUN), layer(0.52, 0.12, 0.52, "#5A3A26"), layer(0.54, 0.05, 0.6, "#6BBF59"), crown(0.5, 0.63)]),
  mergeGeometries([layer(0.62, 0.14, 0.07, BUN), layer(0.66, 0.16, 0.22, "#4A2E1E"), layer(0.6, 0.06, 0.33, "#D8262B"), layer(0.66, 0.06, 0.39, "#6BBF59"), crown(0.62, 0.42)]),
].map((g) => (g.computeVertexNormals(), g));
const pedestal = painted(new CylinderGeometry(0.55, 0.65, 1, 12).translate(0, 0.5, 0), "#2B303A");
pedestal.computeVertexNormals();
const material = new MeshStandardMaterial({ vertexColors: true, flatShading: true });

/** The burger joint's vote (M5): a burger on a pedestal; E there votes for it (kept in your browser). */
export function VoteToy({ toy }: { toy: Toy }) {
  const flips = useGame((s) => s.toys[toy.id]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else if (toy.choice) {
      useGame.getState().setVote(toy.choice.name);
      play("rep");
    }
  }, [flips, toy.choice]);
  return (
    <NearOnly at={toy.button} radius={35}>
      <group position={toy.button}>
        <mesh geometry={pedestal} material={material} castShadow />
        <mesh geometry={BURGERS[toy.choice?.index ?? 0]} material={material} position={[0, 1.05, 0]} rotation-y={0.4} castShadow />
      </group>
    </NearOnly>
  );
}
