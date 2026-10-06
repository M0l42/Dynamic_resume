import { useLayoutEffect, useMemo, useRef } from "react";
import { BoxGeometry, Color, CylinderGeometry, Float32BufferAttribute, Matrix4, PlaneGeometry, type BufferGeometry, type InstancedMesh } from "three";
import { formatRange } from "../content/format";
import { useGame } from "../core/store";
import { GATE_FONT, fitFontSize, gateWidth } from "./fitText";
import { PALETTE } from "./Environment";
import { Label } from "./Label";
import { MountainMesh } from "./MountainMesh";
import { PLAN } from "./plan";
import { hillCenter } from "./hills";
import { BuildingMesh, Installations, ScreenClock, Totems } from "./Buildings";
import { LifeFloor } from "../games/life/view";
import { SnakeToy } from "../games/snake/view";
import { ScreenFootage } from "./ScreenFootage";
import { BarrierToy } from "../games/barrier/view";
import { GauntletToy } from "../games/gauntlet/view";
import { ShredderToy } from "../games/shredder/view";
import { SmashToy } from "../games/smash/view";
import { MarathonToy } from "../games/marathon/view";
import { RiftToy } from "../games/rift/view";
import { Corners } from "./Corners";
import { GymToy } from "../games/gym/view";
import { GymBuilding } from "./GymBuilding";
import { CarriedTray, RestaurantBuilding } from "./RestaurantBuilding";
import { ParkourToy } from "../games/parkour/view";
import { Decor } from "./Decor";
import { DistanceCull } from "./DistanceCull";

/** Signs are unreadable (and fogged) past these distances: don't pay draw calls for them. */
const SIGN_VISIBLE = 70;
const TEXT_VISIBLE = 40;
import { FOOTPATH_WIDTH, GYM_ROAD_WIDTH, RIM, SIGNPOST_POSITION, signBoardHeight, type ExhibitSpot } from "./worldPlan";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * M1 blockout visuals: plaza, roads, towns, workshop, mountain, and labeled signs.
 * Visual only; collisions live in CoreColliders (2A). Final art replaces this per zone (M2+).
 */

const ROAD_COLOR = { career: "#B9A58C", workshop: "#A89A8A", hobby: "#9C8F7E", plaza: "#CDBFA8" } as const;

/** Dirt footpaths from the road to back-row buildings, merged into one mesh. */
function Footpaths() {
  const geometry = useMemo(() => {
    const parts = PLAN.footpaths.map((f) => {
      const [ax, az] = f.from;
      const [bx, bz] = f.to;
      const length = Math.hypot(bx - ax, bz - az) + 1;
      const g = new PlaneGeometry(FOOTPATH_WIDTH, length);
      g.rotateX(-Math.PI / 2);
      g.rotateY(Math.atan2(bx - ax, bz - az));
      g.translate((ax + bx) / 2, 0.022, (az + bz) / 2);
      return g;
    });
    return parts.length ? mergeGeometries(parts) : null;
  }, []);
  if (!geometry) return null;
  return (
    <mesh geometry={geometry} receiveShadow name="footpaths">
      <meshStandardMaterial color={ROAD_COLOR.hobby} />
    </mesh>
  );
}

/** The spur of road from the ring road to the gym's door. */
function GymRoad({ road }: { road: { from: [number, number]; to: [number, number] } }) {
  const [ax, az] = road.from;
  const [bx, bz] = road.to;
  return (
    <group position={[(ax + bx) / 2, 0.023, (az + bz) / 2]} rotation-y={Math.atan2(bx - ax, bz - az)}>
      <mesh rotation-x={-Math.PI / 2} receiveShadow name="gym-road">
        <planeGeometry args={[GYM_ROAD_WIDTH, Math.hypot(bx - ax, bz - az)]} />
        <meshStandardMaterial color={ROAD_COLOR.career} />
      </mesh>
    </group>
  );
}

/** The loop road around the mountain (a flat ring), plus the trail up to the wall. */
function Roads() {
  const { ring, trail } = PLAN;
  const [cx, , cz] = ring.center;
  const trailLength = Math.abs(trail.to[1] - trail.from[1]);
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[cx, 0.02, cz]} receiveShadow name="ring-road">
        <ringGeometry args={[ring.radius - ring.width / 2, ring.radius + ring.width / 2, 160, 1]} />
        <meshStandardMaterial color={ROAD_COLOR.career} />
      </mesh>
      {PLAN.gym && <GymRoad road={PLAN.gym.road} />}
      <mesh rotation-x={-Math.PI / 2} position={[trail.from[0], 0.025, (trail.from[1] + trail.to[1]) / 2]} receiveShadow>
        <planeGeometry args={[trail.width, trailLength]} />
        <meshStandardMaterial color={ROAD_COLOR.hobby} />
      </mesh>
    </>
  );
}


function titleOf(e: ExhibitSpot, lang: "en" | "fr") {
  return typeof e.title === "string" ? e.title : e.title[lang];
}

/** Sign text width (m): the board is 3.4 m wide with a small margin. */
const SIGN_TEXT_WIDTH = 3.1;

/**
 * Exhibit sign (D5): name, then job title or degree, then dates ("ongoing" when current).
 * Full content opens as an HTML panel. Text shrinks to fit, then wraps (M1 feedback).
 */
function ExhibitSign({ e }: { e: ExhibitSpot }) {
  const lang = useGame((s) => s.lang);
  const accent = { career: PALETTE.career, workshop: PALETTE.workshop, hobby: PALETTE.hobby }[e.zone];
  const title = titleOf(e, lang);
  const role = e.role?.[lang];
  const dates = e.dates && formatRange(e.dates.start, e.dates.end, lang);
  const boardHeight = signBoardHeight(e);
  return (
    // A sign up on the mountain (the arena's) is only readable up close: it draws within 25 m.
    <DistanceCull radius={e.position[1] > 2 ? 25 : SIGN_VISIBLE} position={e.position} rotation-y={e.facing} name={`sign-${e.id}`}>
      <mesh position={[0, 0.7, 0]} castShadow>
        <boxGeometry args={[0.12, 1.4, 0.12]} />
        <meshStandardMaterial color="#6B5344" flatShading />
      </mesh>
      <group position={[0, 1.4 + boardHeight / 2, 0]}>
        <mesh castShadow>
          <boxGeometry args={[3.4, boardHeight, 0.1]} />
          <meshStandardMaterial color={accent} flatShading />
        </mesh>
        <DistanceCull radius={TEXT_VISIBLE}>
        <Label
          position={[0, boardHeight / 2 - 0.26, 0.06]}
          fontSize={fitFontSize(title, SIGN_TEXT_WIDTH, 0.3)}
          maxWidth={SIGN_TEXT_WIDTH}
          textAlign="center"
        >
          {title}
        </Label>
        {role && (
          <Label
            position={[0, 0, 0.06]}
            fontSize={fitFontSize(role, SIGN_TEXT_WIDTH, 0.19, 0.14)}
            maxWidth={SIGN_TEXT_WIDTH}
            textAlign="center"
            lineHeight={1.1}
          >
            {role}
          </Label>
        )}
        {dates && (
          <Label mono position={[0, -boardHeight / 2 + 0.2, 0.06]} fontSize={0.15}>
            {dates}
          </Label>
        )}
        </DistanceCull>
      </group>
    </DistanceCull>
  );
}

/** Plaza signpost: one labeled arm per zone, pointing down its road. */
const SIGNPOST_ARMS = [
  { label: { en: "Career", fr: "Parcours" }, yaw: Math.PI, y: 3.0, color: PALETTE.career }, // west
  { label: { en: "Workshop", fr: "Atelier" }, yaw: 0, y: 2.55, color: PALETTE.workshop }, // east
  { label: { en: "Hobbies", fr: "Loisirs" }, yaw: Math.PI / 2, y: 2.1, color: PALETTE.hobby }, // north
];
const signpostGeometry = (() => {
  const paint = (g: BufferGeometry, color: string) => {
    const out = g.index ? g.toNonIndexed() : g;
    const c = new Color(color);
    out.deleteAttribute("uv");
    out.setAttribute("color", new Float32BufferAttribute(Array.from({ length: out.getAttribute("position").count }, () => [c.r, c.g, c.b]).flat(), 3));
    return out;
  };
  return mergeGeometries([
    paint(new CylinderGeometry(0.1, 0.12, 3.4, 6).translate(0, 1.7, 0), "#6B5344"),
    ...SIGNPOST_ARMS.map((a) => paint(new BoxGeometry(2, 0.38, 0.08).translate(1.05, 0, 0).rotateY(a.yaw).translate(0, a.y, 0), a.color)),
  ]);
})();

function Signpost() {
  const lang = useGame((s) => s.lang);
  const arms = SIGNPOST_ARMS;
  return (
    // In the plaza, just north of the ring road that runs through it.
    <group position={SIGNPOST_POSITION} name="signpost">
      {/* Post and arms in one mesh (spawn looks right at it: draw-call budget, 12A). */}
      <mesh geometry={signpostGeometry} castShadow>
        <meshStandardMaterial vertexColors flatShading />
      </mesh>
      {arms.map((a) => (
        <group key={a.label.en} position={[0, a.y, 0]} rotation-y={a.yaw}>
          {/* Both faces, so the label reads from either side of the plaza. */}
          <Label position={[1.05, 0, 0.05]} fontSize={0.24}>{a.label[lang]}</Label>
          <Label position={[1.05, 0, -0.05]} rotation-y={Math.PI} fontSize={0.24}>{a.label[lang]}</Label>
        </group>
      ))}
    </group>
  );
}

function TownGate({ name, position, yaw }: { name: string; position: [number, number, number]; yaw: number }) {
  const w = gateWidth(name); // long names get a wider board instead of spilling off it
  return (
    // Faces back along the road, toward travelers coming from spawn.
    <group position={position} rotation-y={yaw}>
      {[-(w / 2 - 0.3), w / 2 - 0.3].map((x) => (
        <mesh key={x} position={[x, 1.6, 0]} castShadow>
          <boxGeometry args={[0.2, 3.2, 0.2]} />
          <meshStandardMaterial color="#6B5344" flatShading />
        </mesh>
      ))}
      <mesh position={[0, 3.3, 0]} castShadow>
        <boxGeometry args={[w, 0.7, 0.14]} />
        <meshStandardMaterial color={PALETTE.career} flatShading />
      </mesh>
      <Label position={[0, 3.3, 0.09]} fontSize={fitFontSize(name, w - 0.4, GATE_FONT)} maxWidth={w - 0.3} textAlign="center">
        {name}
      </Label>
    </group>
  );
}

const HILLS = [...PLAN.hills, ...PLAN.rim];
export const GROUND_RADIUS = RIM.radius + 90;

/** All hills (and the rim) in one instanced draw call; they receive shadows but cast none (low, gentle caps). */
function Hills() {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new Matrix4();
    HILLS.forEach((h, i) => {
      const [x, y, z] = hillCenter(h);
      mesh.setMatrixAt(i, m.makeScale(h.radius, h.radius, h.radius).setPosition(x, y, z));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, []);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, HILLS.length]} receiveShadow>
      <sphereGeometry args={[1, 18, 12]} />
      <meshStandardMaterial color={PALETTE.terrain} flatShading />
    </instancedMesh>
  );
}

export function Blockout() {
  return (
    <>
      {/* Out past the rim hills, so the world never shows an edge. */}
      <mesh rotation-x={-Math.PI / 2} position={[PLAN.ring.center[0], 0, PLAN.ring.center[2]]} receiveShadow name="ground">
        <circleGeometry args={[GROUND_RADIUS, 96]} />
        <meshStandardMaterial color={PALETTE.terrain} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, 0]} receiveShadow>
        <circleGeometry args={[PLAN.plazaRadius, 32]} />
        <meshStandardMaterial color={ROAD_COLOR.plaza} />
      </mesh>
      <Roads />
      <Footpaths />
      <Hills />
      {PLAN.towns.map((t) => (
        <group key={t.id} name={`town-${t.id}`}>
          <TownGate name={t.name} position={t.gate.position} yaw={t.gate.yaw} />
          {t.buildings.map((b) => (
            <BuildingMesh key={b.exhibitId} b={b} />
          ))}
        </group>
      ))}
      {PLAN.workshop.map((b) => (
        <BuildingMesh key={b.exhibitId} b={b} />
      ))}
      {PLAN.exhibits
        .filter((e) => e.kind !== "secret") // secrets have no sign: that's the point
        .map((e) => (
          <ExhibitSign key={e.id} e={e} />
        ))}
      <Decor />
      <Corners />
      <GymBuilding />
      <RestaurantBuilding />
      <CarriedTray />
      <Totems totems={PLAN.totems} />
      {PLAN.toys.map((t) =>
        t.display === "life" ? (
          <LifeFloor key={t.id} toy={t} />
        ) : t.display === "snake" ? (
          <SnakeToy key={t.id} toy={t} />
        ) : t.display === "barrier" ? (
          <BarrierToy key={t.id} toy={t} />
        ) : t.display === "gauntlet" ? (
          <GauntletToy key={t.id} toy={t} />
        ) : t.display === "shredder" ? (
          <ShredderToy key={t.id} toy={t} />
        ) : t.display === "smash" ? (
          <SmashToy key={t.id} toy={t} />
        ) : t.display === "marathon" ? (
          <MarathonToy key={t.id} toy={t} />
        ) : t.display === "rift" ? (
          <RiftToy key={t.id} toy={t} />
        ) : t.display === "order" || t.display === "seat" || t.display === "bin" ? null /* drawn by the restaurant */ : t.display === "gym" ? (
          <GymToy key={t.id} toy={t} />
        ) : t.display === "parkour" ? (
          <ParkourToy key={t.id} toy={t} />
        ) : (
          <ScreenFootage key={t.id} toy={t} />
        ),
      )}
      <Installations installations={PLAN.installations} />
      <ScreenClock />
      <MountainMesh />
      <Signpost />
    </>
  );
}
