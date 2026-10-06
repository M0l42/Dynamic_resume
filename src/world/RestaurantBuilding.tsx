import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BoxGeometry, Color, CylinderGeometry, Float32BufferAttribute, MeshStandardMaterial, SphereGeometry, Vector3, type BufferGeometry, type Group } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { burgerGeometry } from "../games/restaurant/burgers";
import type { Tray } from "../games/restaurant/logic";
import { useGame } from "../core/store";
import { followBody, jointPosition } from "./Arm";
import { Label } from "./Label";
import { NearOnly } from "./NearOnly";
import { PLAN } from "./plan";
import { BIN_AT, SEATS, COUNTER_DEPTH, COUNTER_HEIGHT, COUNTER_TILL_Z, COUNTER_Z, DOOR_WIDTH, DOOR_X, RESTAURANT_SIZE, TABLES, TALL_TABLE_AT, TILLS, WALL } from "./restaurant";
import { useHallShell } from "./useHallShell";

function paint(g: BufferGeometry, color: string): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  for (const a of ["uv", "normal"]) if (out.getAttribute(a)) out.deleteAttribute(a);
  const c = new Color(color);
  out.setAttribute("color", new Float32BufferAttribute(Array.from({ length: out.getAttribute("position").count }, () => [c.r, c.g, c.b]).flat(), 3));
  return out;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) => paint(new BoxGeometry(w, h, d).translate(x, y, z), color);
const cyl = (r: number, h: number, x: number, y: number, z: number, color: string, seg = 10) => paint(new CylinderGeometry(r, r, h, seg).translate(x, y, z), color);
const merged = (parts: BufferGeometry[]) => {
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return g;
};

const [W, H, D] = RESTAURANT_SIZE;
const CREAM = "#EFE3C8";
const RED = "#C8262B";
const YELLOW = "#F2C230";
const ORANGE = "#E0701F";
const BROWN = "#5A3A26";
const STEEL = "#B4BBC4";
const DARK = "#26303B";
const GLASS = "#A9D3E6";
const SKIN = "#E3B58C";
/** The facade's left half wears McDonald's colors (red, yellow), the right half Burger King's (orange, brown). */
const SIDE_COLORS = [
  { main: RED, accent: YELLOW },
  { main: ORANGE, accent: BROWN },
];

const FRONT_Z = -D / 2;
const DOOR_L = DOOR_X - DOOR_WIDTH / 2;
const DOOR_R = DOOR_X + DOOR_WIDTH / 2;
/** The front wall's two pieces, either side of the door: [center x, width]. */
const FRONT_PIECES: [number, number][] = [
  [(-W / 2 + DOOR_L) / 2, DOOR_L + W / 2],
  [(DOOR_R + W / 2) / 2, W / 2 - DOOR_R],
];

const walls = merged([
  box(W - 2 * WALL, H, WALL, 0, H / 2, D / 2 - WALL / 2, CREAM),
  ...[-1, 1].map((s) => box(WALL, H, D, s * (W / 2 - WALL / 2), H / 2, 0, CREAM)),
  ...FRONT_PIECES.map(([x, w]) => box(w, H, WALL, x, H / 2, FRONT_Z + WALL / 2, CREAM)),
  box(DOOR_WIDTH, H - 2.6, WALL, DOOR_X, 2.6 + (H - 2.6) / 2, FRONT_Z + WALL / 2, CREAM),
  // Colored bands round the outside: red and yellow on the left of the front, orange and brown on the right; the sides and back take both.
  box(DOOR_L + W / 2 + 0.1, 0.9, 0.06, (-W / 2 + DOOR_L) / 2, 0.45, FRONT_Z - 0.03, SIDE_COLORS[0]!.main),
  box(DOOR_L + W / 2 + 0.1, 0.18, 0.06, (-W / 2 + DOOR_L) / 2, 1.0, FRONT_Z - 0.03, SIDE_COLORS[0]!.accent),
  box(W / 2 - DOOR_R + 0.1, 0.9, 0.06, (DOOR_R + W / 2) / 2, 0.45, FRONT_Z - 0.03, SIDE_COLORS[1]!.main),
  box(W / 2 - DOOR_R + 0.1, 0.18, 0.06, (DOOR_R + W / 2) / 2, 1.0, FRONT_Z - 0.03, SIDE_COLORS[1]!.accent),
  box(DOOR_WIDTH + 0.5, 0.2, 0.1, DOOR_X, 2.62, FRONT_Z - 0.05, YELLOW), // over the door
  ...[-1, 1].map((s) => box(0.06, 0.9, D + 0.1, s * (W / 2 + 0.03), 0.45, 0, s < 0 ? RED : ORANGE)),
  ...[-1, 1].map((s) => box(0.06, 0.18, D + 0.1, s * (W / 2 + 0.03), 1.0, 0, s < 0 ? YELLOW : BROWN)),
  box(W + 0.1, 0.9, 0.06, 0, 0.45, D / 2 + 0.03, RED),
  // Windows: a long one on the front's left, a small one on its right, two on each side.
  box(6.2, 1.5, 0.06, -2.6, 1.9, FRONT_Z - 0.03, GLASS),
  box(1, 1.5, 0.06, 6.9, 1.9, FRONT_Z - 0.03, GLASS),
  ...[-1, 1].flatMap((s) => [-2.4, 2.4].map((z) => box(0.06, 1.5, 3, s * (W / 2 + 0.03), 1.9, z, GLASS))),
  // The back wall, inside: a tiled lower half, shelves, the vent hood over the grill.
  box(W - 2 * WALL, 1.2, 0.05, 0, 0.6, D / 2 - WALL - 0.03, "#D9D2C3"),
  // The menu boards, dark with a colored frame.
  ...[-3.6, 3.4].flatMap((x, i) => [box(5.4, 1.5, 0.06, x, 2.9, D / 2 - WALL - 0.04, DARK), box(5.6, 0.1, 0.07, x, 3.7, D / 2 - WALL - 0.04, SIDE_COLORS[i]!.main), box(5.6, 0.1, 0.07, x, 2.1, D / 2 - WALL - 0.04, SIDE_COLORS[i]!.main)]),
]);

const floor = merged([
  box(W, 0.06, D, 0, 0.03, 0, "#D8CCB4"),
  box(DOOR_WIDTH, 0.07, 3.2, DOOR_X, 0.035, FRONT_Z + 1.6, "#9C2A27"), // a mat inside the door
  box(W - 2 * WALL, 0.07, 0.5, 0, 0.035, COUNTER_Z - COUNTER_DEPTH / 2 - 0.35, "#B83A33"), // the queue lane along the counter
]);

const roof = merged([
  box(W + 0.8, 0.35, D + 0.8, 0, H + 0.18, 0, "#6B2A26"),
  ...[-3.5, 0, 3.5].map((x) => box(0.5, 0.06, D - 2, x, H - 0.03, 0, "#FFF4D6")),
  // The roof sign's board and two giant burgers, one each side of it.
  box(7.4, 1.5, 0.25, 0, H + 1.2, FRONT_Z + 0.4, RED),
  box(7.6, 0.14, 0.3, 0, H + 1.98, FRONT_Z + 0.4, YELLOW),
  box(7.6, 0.14, 0.3, 0, H + 0.42, FRONT_Z + 0.4, YELLOW),
  burgerGeometry(0, 1.5, [-5.2, H + 0.35, FRONT_Z + 0.8]),
  burgerGeometry(1, 1.3, [5.2, H + 0.35, FRONT_Z + 0.8]),
]);

const cashier = (x: number, shirt: string, hat: string) => [
  box(0.5, 0.75, 0.3, x, 1.1, 4.5, shirt),
  box(0.4, 0.75, 0.25, x, 0.4, 4.5, DARK),
  paint(new SphereGeometry(0.17, 10, 8).translate(x, 1.65, 4.5), SKIN),
  box(0.36, 0.1, 0.36, x, 1.82, 4.5, hat),
  ...[-1, 1].map((s) => box(0.12, 0.55, 0.12, x + s * 0.33, 1.05, 4.38, shirt)),
];
const table = (x: number, z: number, bench: string) => [
  box(1.4, 0.06, 0.8, x, 0.75, z, "#EDE6D6"),
  cyl(0.06, 0.72, x, 0.36, z, STEEL),
  ...[-1, 1].flatMap((s) => [box(1.4, 0.1, 0.45, x, 0.42, z + s * 0.72, bench), box(1.4, 0.5, 0.08, x, 0.7, z + s * 0.96, bench), box(1.3, 0.35, 0.06, x, 0.22, z + s * 0.72, DARK)]),
];
const furniture = merged([
  // The counter: colored front (red and orange halves), a pale top.
  box(W / 2 - WALL, COUNTER_HEIGHT, COUNTER_DEPTH, -W / 4 + WALL / 2, COUNTER_HEIGHT / 2, COUNTER_Z, RED),
  box(W / 2 - WALL, COUNTER_HEIGHT, COUNTER_DEPTH, W / 4 - WALL / 2, COUNTER_HEIGHT / 2, COUNTER_Z, ORANGE),
  box(W - 2 * WALL, 0.06, COUNTER_DEPTH + 0.2, 0, COUNTER_HEIGHT + 0.03, COUNTER_Z, "#EDE6D6"),
  ...TILLS.flatMap((t) => [box(0.5, 0.3, 0.4, t.x, COUNTER_HEIGHT + 0.21, COUNTER_TILL_Z + 0.2, DARK), box(0.4, 0.22, 0.04, t.x, COUNTER_HEIGHT + 0.36, COUNTER_TILL_Z + 0.01, "#4CC46A"), box(0.2, 0.04, 0.2, t.x + 0.45, COUNTER_HEIGHT + 0.09, COUNTER_TILL_Z, YELLOW)]),
  // The kitchen behind: a steel run along the back wall (grill, fryers), a hood, a fridge, shelves of buns.
  box(W - 2 * WALL - 1.6, 0.9, 0.7, -0.8, 0.45, D / 2 - WALL - 0.4, STEEL),
  box(1.6, 0.06, 0.6, -5.4, 0.93, D / 2 - WALL - 0.4, DARK), // the grill
  ...[0.4, 1.2].map((x) => box(0.6, 0.12, 0.5, x, 0.96, D / 2 - WALL - 0.4, "#3A3F47")), // fryers
  box(2.4, 0.55, 0.8, -5.4, 1.9, D / 2 - WALL - 0.45, STEEL),
  box(1, 1.9, 0.7, W / 2 - WALL - 0.6, 0.95, D / 2 - WALL - 0.5, "#E6EBF0"),
  box(2.4, 0.06, 0.4, 3.0, 1.55, D / 2 - WALL - 0.3, "#8A6A4B"),
  ...[2.3, 3.0, 3.7].map((x) => cyl(0.18, 0.2, x, 1.68, D / 2 - WALL - 0.3, "#D9923F")),
  // The staff: a McDonald's-colored crew member at the left till, a Burger King-colored one at the right.
  ...cashier(TILLS[0]!.x, RED, YELLOW),
  ...cashier(TILLS[1]!.x, BROWN, ORANGE),
  // Dining: booths, a tall table with stools, a bin, posters on the side wall.
  ...TABLES.flatMap(([x, z], i) => table(x, z, i % 2 === 0 ? RED : ORANGE)),
  box(1, 0.06, 1.6, TALL_TABLE_AT[0], 1.08, TALL_TABLE_AT[1], "#EDE6D6"),
  cyl(0.07, 1.05, TALL_TABLE_AT[0], 0.52, TALL_TABLE_AT[1], STEEL),
  ...[-1, 1].flatMap((s) => [cyl(0.25, 0.08, TALL_TABLE_AT[0] + 0.05, 0.72, TALL_TABLE_AT[1] + s * 1.15, RED), cyl(0.04, 0.7, TALL_TABLE_AT[0] + 0.05, 0.35, TALL_TABLE_AT[1] + s * 1.15, STEEL)]),
  box(0.7, 1, 0.7, BIN_AT[0], 0.5, BIN_AT[1], "#3B5B45"),
  box(0.76, 0.08, 0.76, BIN_AT[0], 1.04, BIN_AT[1], DARK),
  ...[-1.8, 1.8].map((z) => box(0.05, 1.3, 0.9, -W / 2 + WALL + 0.03, 2.1, z - 1.2, z < 0 ? RED : YELLOW)),
]);

const material = new MeshStandardMaterial({ vertexColors: true, flatShading: true });

/** A tray on the counter: the burger (if a meal), fries, a drink, nuggets, as ordered. */
/** `y`: the surface it sits on (the counter, a table, or 0 for the one you carry). */
function trayGeometry(tray: Tray, y: number): BufferGeometry {
  return merged([
    box(0.9, 0.04, 0.6, 0, y + 0.02, 0, "#3A3F47"),
    ...(tray.burger !== null ? [burgerGeometry(tray.burger, 0.28, [-0.2, y + 0.04, 0])] : []),
    ...(tray.fries ? [box(0.16, 0.14, 0.12, 0.12, y + 0.11, -0.12, RED), box(0.14, 0.1, 0.1, 0.12, y + 0.23, -0.12, YELLOW)] : []),
    ...(tray.drink ? [cyl(0.07, 0.2, 0.32, y + 0.14, 0.08, "#FFFFFF"), cyl(0.075, 0.07, 0.32, y + 0.12, 0.08, RED)] : []),
    ...(tray.nuggets ? [box(0.22, 0.08, 0.16, 0.05, y + 0.08, 0.17, ORANGE), ...[-0.06, 0.04, 0.12].map((x) => box(0.06, 0.05, 0.06, 0.05 + x * 0.5, y + 0.15, 0.17, "#C8863A"))] : []),
  ]);
}

const COUNTER_TOP = COUNTER_HEIGHT + 0.06;
const TABLE_TOP = 0.78;
function TrayMesh({ tray, at, y }: { tray: Tray; at: [number, number]; y: number }) {
  const geometry = useMemo(() => trayGeometry(tray, y), [tray, y]);
  return <mesh geometry={geometry} material={material} position={[at[0], 0, at[1]]} castShadow />;
}

/** The tray sits a little above the hands' bones (the palms are under it). */
const TRAY_ON_PALMS = 0.03;
const handL = new Vector3();
const handR = new Vector3();

/** The tray in your hands: carried between the avatar's two hands (follows the body's turn, rests on the palms). */
export function CarriedTray() {
  const tray = useGame((s) => s.carrying);
  const group = useRef<Group>(null);
  const geometry = useMemo(() => (tray ? trayGeometry(tray, 0) : null), [tray]);
  useFrame(() => {
    const o = group.current;
    if (!o) return;
    o.visible = useGame.getState().mode.kind === "walk" && followBody(o);
    // Between the two hands, resting on the palms; with no avatar, out in front of the body.
    if (jointPosition("hand", "left", handL) && jointPosition("hand", "right", handR)) o.position.copy(handL).add(handR).multiplyScalar(0.5);
    else o.translateZ(-0.6);
  });
  if (!tray || !geometry) return null;
  return (
    <group ref={group}>
      <mesh geometry={geometry} material={material} position={[0, TRAY_ON_PALMS, 0]} castShadow />
    </group>
  );
}

/**
 * The burger joint (M6; layout in restaurant.ts, the order in ui/OrderPanel): a walk-in
 * restaurant by the road. Step inside and the roof lifts away and the walls turn
 * see-through, so the camera (which stays outside) can see you at the counter. A tray with
 * your order appears at the till.
 */
export function RestaurantBuilding() {
  const r = PLAN.restaurant;
  const { wallMesh, roofMesh, wallMaterial } = useHallShell(r?.center, r?.yaw ?? 0, W, D);
  const trays = useGame((s) => s.trays);
  if (!r) return null;
  const names = r.choices.map((c) => c.name.toUpperCase());
  return (
    <NearOnly at={r.center} radius={90}>
      <group name="burger-joint" position={[r.center[0], 0, r.center[2]]} rotation-y={r.yaw}>
        <mesh geometry={floor} material={material} receiveShadow />
        <mesh ref={wallMesh} geometry={walls} material={wallMaterial} castShadow receiveShadow />
        <group ref={roofMesh}>
          <mesh geometry={roof} material={material} castShadow receiveShadow />
          {/* The roof sign, readable from the road (the door's face looks at -Z). */}
          <Label position={[0, H + 1.2, FRONT_Z + 0.26]} rotation-y={Math.PI} fontSize={0.62} color="#FFFFFF" outlineWidth={0.03} outlineColor={DARK}>
            BURGER JOINT
          </Label>
        </group>
        <mesh geometry={furniture} material={material} castShadow receiveShadow />
        {/* The menu boards on the back wall, facing the room. */}
        {names.map((name, i) => (
          <Label key={name} position={[i === 0 ? -3.6 : 3.4, 3.0, D / 2 - WALL - 0.09]} rotation-y={Math.PI} fontSize={0.5} color={SIDE_COLORS[i % 2]!.accent} outlineWidth={0.02} outlineColor={DARK}>
            {`${name} MEAL`}
          </Label>
        ))}
        <Label position={[-3.6, 2.45, D / 2 - WALL - 0.09]} rotation-y={Math.PI} fontSize={0.2} color="#FFFFFF">
          {"FRIES · NUGGETS · SHAKES · COLA"}
        </Label>
        <Label position={[3.4, 2.45, D / 2 - WALL - 0.09]} rotation-y={Math.PI} fontSize={0.2} color="#FFFFFF">
          {"YOUR MEAL IS YOUR VOTE"}
        </Label>
        {SEATS.map((seat) => (trays[seat.id] ? <TrayMesh key={seat.id} tray={trays[seat.id]!} at={seat.table} y={TABLE_TOP} /> : null))}
        {TILLS.map((t) => (trays[t.id] ? <TrayMesh key={t.id} tray={trays[t.id]!} at={t.tray} y={COUNTER_TOP} /> : null))}
      </group>
    </NearOnly>
  );
}
