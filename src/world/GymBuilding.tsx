import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BoxGeometry, Color, CylinderGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bodies } from "../core/bodies";
import { useGame } from "../core/store";
import { DOOR_WIDTH, GYM_DECOR, GYM_SIZE, GYM_STATIONS, WALL } from "./gym";
import { Label } from "./Label";
import { NearOnly } from "./NearOnly";
import { PLAN } from "./plan";

function paint(g: BufferGeometry, color: string): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  for (const a of ["uv", "normal"]) if (out.getAttribute(a)) out.deleteAttribute(a);
  const c = new Color(color);
  out.setAttribute("color", new Float32BufferAttribute(Array.from({ length: out.getAttribute("position").count }, () => [c.r, c.g, c.b]).flat(), 3));
  return out;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) => paint(new BoxGeometry(w, h, d).translate(x, y, z), color);
const merged = (parts: BufferGeometry[]) => {
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return g;
};

const [W, H, D] = GYM_SIZE;
const STEEL = "#9AA3AD";
const BLACK = "#1D1F24";
const WALL_COLOR = "#D9D2C3";
const ACCENT = "#C8743A";

/** The walls: cream concrete with an accent band, a lintel over the door, windows, mirrors on the back wall. */
const walls = merged([
  box(W - 2 * WALL, H, WALL, 0, H / 2, D / 2 - WALL / 2, WALL_COLOR),
  ...[-1, 1].map((s) => box(WALL, H, D, s * (W / 2 - WALL / 2), H / 2, 0, WALL_COLOR)),
  ...[-1, 1].map((s) => box((W - DOOR_WIDTH) / 2 - WALL, H, WALL, s * (DOOR_WIDTH / 2 + (W - DOOR_WIDTH) / 4 - WALL / 2), H / 2, -D / 2 + WALL / 2, WALL_COLOR)),
  box(DOOR_WIDTH, H - 3.1, WALL, 0, 3.1 + (H - 3.1) / 2, -D / 2 + WALL / 2, WALL_COLOR),
  // The accent band round the outside, low on the wall.
  box(W + 0.1, 0.5, 0.06, 0, 0.9, -D / 2 - 0.03, ACCENT),
  box(W + 0.1, 0.5, 0.06, 0, 0.9, D / 2 + 0.03, ACCENT),
  ...[-1, 1].map((s) => box(0.06, 0.5, D + 0.1, s * (W / 2 + 0.03), 0.9, 0, ACCENT)),
  // Windows on the front, either side of the door, and along both sides.
  ...[-1, 1].map((s) => box(4, 1.3, 0.06, s * 6.2, 2.5, -D / 2 - 0.03, "#A9D3E6")),
  ...[-1, 1].flatMap((s) => [-3.5, 3.5].map((z) => box(0.06, 1.3, 4, s * (W / 2 + 0.03), 2.5, z, "#A9D3E6"))),
  // Mirrors on the back wall, inside.
  ...[-6, -2, 2, 6].map((x) => box(3.4, 2, 0.05, x, 2, D / 2 - WALL - 0.03, "#C8DCE6")),
  box(W - 2 * WALL, 0.25, 0.06, 0, 0.9, D / 2 - WALL - 0.03, ACCENT),
]);

/** The floor mat and the roof (with its light strips underneath). */
const floor = merged([
  box(W, 0.06, D, 0, 0.03, 0, "#2B2F36"),
  box(2.4, 0.07, D, 0, 0.035, 0, "#3A4250"), // a lane from the door
  box(W, 0.07, 0.2, 0, 0.035, 0, ACCENT),
]);
const roof = merged([
  box(W + 0.8, 0.35, D + 0.8, 0, H + 0.18, 0, "#4A5160"),
  ...[-4, 0, 4].map((x) => box(0.5, 0.06, D - 2, x, H - 0.03, 0, "#FFF4D6")),
]);

const treadmill = () => [
  box(1, 0.1, 2, 0, 0.05, 0, "#2B2F36"),
  box(1.1, 0.12, 0.1, 0, 0.06, -1.05, BLACK),
  ...[-0.5, 0.5].map((x) => box(0.08, 0.35, 2.1, x, 0.17, 0, BLACK)),
  ...[-0.4, 0.4].map((x) => box(0.08, 1.1, 0.08, x, 0.9, 0.9, STEEL)),
  box(0.9, 0.3, 0.2, 0, 1.4, 0.9, "#26303B"),
  box(0.7, 0.14, 0.04, 0, 1.4, 0.79, "#4CC46A"),
];
const dumbbells = () => [
  box(3.2, 0.12, 0.7, 0, 0.55, 0, "#2B2F36"),
  ...[-1.4, 0, 1.4].map((x) => box(0.08, 0.55, 0.6, x, 0.28, 0, STEEL)),
  ...[-1.2, -0.6, 0, 0.6, 1.2].flatMap((x, i) => [
    paintCyl(0.08, 0.08, 0.34, 8, x, 0.7, 0, i % 2 ? "#C8372D" : "#1F5FE0", true),
    paintCyl(0.13, 0.13, 0.08, 8, x - 0.14, 0.7, 0, BLACK, true),
    paintCyl(0.13, 0.13, 0.08, 8, x + 0.14, 0.7, 0, BLACK, true),
  ]),
];
// A squat rack: four uprights, J-hooks for the bar (the bar itself is the station's, it moves).
const squat = () => [
  ...[-1, 1].flatMap((x) => [box(0.1, 2.2, 0.1, x, 1.1, -0.7, STEEL), box(0.1, 2.2, 0.1, x, 1.1, 0.7, STEEL), box(0.1, 0.08, 1.5, x, 0.05, 0, BLACK), box(0.12, 0.08, 1.5, x, 2.2, 0, STEEL), box(0.12, 0.1, 0.3, x, 1.45, 0, "#C8372D")]),
  box(2.1, 0.1, 0.1, 0, 2.2, 0.7, STEEL),
];
function paintCyl(rt: number, rb: number, h: number, seg: number, x: number, y: number, z: number, color: string, alongX = false) {
  const g = new CylinderGeometry(rt, rb, h, seg);
  if (alongX) g.rotateZ(Math.PI / 2);
  return paint(g.translate(x, y, z), color);
}
const equipment = merged([
  ...GYM_DECOR.flatMap((e) => dumbbells().map((g) => g.rotateY(e.yaw).translate(e.at[0], 0, e.at[1]))),
  ...GYM_STATIONS.filter((st) => st.kind === "squat").flatMap((st) => squat().map((g) => g.translate(st.at[0], 0, st.at[1]))),
  ...GYM_STATIONS.filter((st) => st.kind === "treadmill").flatMap((st) => treadmill().map((g) => g.translate(st.at[0], 0, st.at[1]))),
]);

const material = new MeshStandardMaterial({ vertexColors: true, flatShading: true });

/**
 * The gym hall (M6; layout in gym.ts, stations in games/gym): a building you walk into by
 * its door. Step inside and the roof lifts away and the walls turn see-through, so the
 * camera (which stays outside) can see you at the benches.
 */
export function GymBuilding() {
  const gym = PLAN.gym;
  const wallMesh = useRef<Mesh>(null);
  const roofMesh = useRef<Mesh>(null);
  const was = useRef(false);
  const wallMaterial = useMemo(() => new MeshStandardMaterial({ vertexColors: true, flatShading: true }), []);
  useFrame(() => {
    if (!gym || useGame.getState().mode.kind !== "walk") return;
    const p = bodies.walker?.currPos;
    if (!p) return;
    const [dx, dz] = [p.x - gym.center[0], p.z - gym.center[2]];
    const [c, s] = [Math.cos(gym.yaw), Math.sin(gym.yaw)];
    const [x, z] = [dx * c - dz * s, dx * s + dz * c];
    const inside = Math.abs(x) < W / 2 && z > -D / 2 - 0.5 && z < D / 2;
    if (inside === was.current) return;
    was.current = inside;
    if (roofMesh.current) roofMesh.current.visible = !inside;
    wallMaterial.transparent = inside;
    wallMaterial.opacity = inside ? 0.3 : 1;
    wallMaterial.depthWrite = !inside;
    wallMaterial.needsUpdate = true;
    if (wallMesh.current) wallMesh.current.castShadow = !inside;
  });
  if (!gym) return null;
  return (
    <NearOnly at={gym.center} radius={90}>
      <group name="gym" position={[gym.center[0], 0, gym.center[2]]} rotation-y={gym.yaw}>
        <mesh geometry={floor} material={material} receiveShadow />
        <mesh ref={wallMesh} geometry={walls} material={wallMaterial} castShadow receiveShadow />
        <mesh ref={roofMesh} geometry={roof} material={material} castShadow receiveShadow />
        <mesh geometry={equipment} material={material} castShadow receiveShadow />
        {/* The sign over the door, readable from the road (the door's face looks at -Z). */}
        <Label position={[0, H - 0.75, -D / 2 - 0.08]} rotation-y={Math.PI} fontSize={0.9} color="#FFFFFF" outlineWidth={0.04} outlineColor="#26303B">
          GYM
        </Label>
      </group>
    </NearOnly>
  );
}
