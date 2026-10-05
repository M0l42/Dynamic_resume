import { useMemo } from "react";
import {
  BoxGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  IcosahedronGeometry,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  TorusGeometry,
  type BufferGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Corner, DecorKind } from "./corners";
import { NearOnly } from "./NearOnly";
import { PLAN } from "./plan";

/** Strips a geometry to positions and paints it one color (so all of a corner merges into one mesh). */
function paint(g: BufferGeometry, color: string): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  for (const a of ["uv", "normal"]) if (out.getAttribute(a)) out.deleteAttribute(a);
  const c = new Color(color);
  out.setAttribute("color", new Float32BufferAttribute(Array.from({ length: out.getAttribute("position").count }, () => [c.r, c.g, c.b]).flat(), 3));
  return out;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) => paint(new BoxGeometry(w, h, d).translate(x, y, z), color);
const wheel = (x: number, y: number, z: number, r = 0.38) => paint(new CylinderGeometry(r, r, 0.25, 10).rotateZ(Math.PI / 2).translate(x, y, z), "#1E1E22");
const pole = (h: number, x = 0, z = 0, color = "#8A8F96") => paint(new CylinderGeometry(0.06, 0.07, h, 6).translate(x, h / 2, z), color);
/** A parol: a five-pointed star lantern with two hanging tails. */
function parolStar(y: number): BufferGeometry[] {
  const parts = Array.from({ length: 5 }, (_, i) => paint(new ConeGeometry(0.14, 0.45, 4).translate(0, 0.3, 0).rotateZ((i / 5) * Math.PI * 2).translate(0, y, 0.1), i % 2 ? "#F2D32C" : "#E5392F"));
  parts.push(paint(new IcosahedronGeometry(0.16, 0).translate(0, y, 0.1), "#FFF4C2"));
  for (const x of [-0.12, 0.12]) parts.push(box(0.05, 0.6, 0.02, x, y - 0.55, 0.1, "#F2D32C"));
  return parts;
}

const MODELS: Record<DecorKind, () => BufferGeometry[]> = {
  // The jeepney: chrome body, a striped flank, a long hood, a roof rack.
  jeepney: () => [
    box(2, 1.5, 3.4, 0, 1.25, -0.4, "#D7DDE4"),
    box(1.9, 0.9, 1.4, 0, 0.95, 1.95, "#C9CED6"),
    box(2.02, 0.5, 3.42, 0, 1.6, -0.4, "#26303B"),
    ...["#E5392F", "#F2D32C", "#1F5FE0"].map((c, i) => box(2.04, 0.08, 3.42, 0, 0.75 + i * 0.1, -0.4, c)),
    box(2.1, 0.1, 3.6, 0, 2.05, -0.4, "#1F5FE0"),
    box(1.6, 0.25, 2.6, 0, 2.2, -0.4, "#8A8F96"),
    box(0.9, 0.25, 0.08, 0, 1.3, 2.66, "#9AA3AD"),
    ...[-0.95, 0.95].flatMap((x) => [wheel(x, 0.4, 1.7), wheel(x, 0.4, -1.4)]),
  ],
  // The tricycle: a motorbike with a blue sidecar.
  tricycle: () => [
    box(0.25, 0.5, 1.4, 0.55, 0.75, 0, "#C8372D"),
    box(0.5, 0.08, 0.08, 0.55, 1.15, 0.65, "#1E1E22"),
    box(1, 1.1, 1.5, -0.35, 1.05, 0, "#1F5FE0"),
    box(1.1, 0.08, 1.7, -0.35, 1.65, 0, "#F2D32C"),
    box(1.02, 0.4, 0.9, -0.35, 1.2, 0.1, "#26303B"),
    wheel(0.55, 0.38, 0.6), wheel(0.55, 0.38, -0.6), wheel(-0.85, 0.38, 0),
  ],
  parol: () => [pole(3.2), box(0.06, 0.06, 0.35, 0, 3.15, 0.15, "#8A8F96"), ...parolStar(2.7)],
  // A street basketball hoop: post, backboard, orange rim.
  hoop: () => [
    paint(new CylinderGeometry(0.08, 0.1, 3.3, 8).translate(0, 1.65, -0.4), "#3A4250"),
    box(0.08, 0.08, 0.5, 0, 3.1, -0.15, "#3A4250"),
    box(1.2, 0.8, 0.05, 0, 3.2, 0.1, "#F4F4F0"),
    box(0.45, 0.35, 0.06, 0, 3.05, 0.11, "#C8372D"),
    paint(new TorusGeometry(0.23, 0.025, 4, 12).rotateX(Math.PI / 2).translate(0, 2.95, 0.38), "#F28C28"),
  ],
  // A mango tree: a broad round crown with ripe mangoes.
  mango: () => [
    paint(new CylinderGeometry(0.18, 0.28, 2.2, 7).translate(0, 1.1, 0), "#6B4A2E"),
    paint(new IcosahedronGeometry(2, 1).scale(1, 0.75, 1).translate(0, 3.1, 0), "#2F7A3A"),
    ...[[1.2, 2.3, 0.9], [-1.1, 2.4, 0.6], [0.3, 2.2, -1.4], [-0.6, 2.1, 1.3], [1.4, 2.6, -0.5]].map(([x, y, z]) => paint(new IcosahedronGeometry(0.16, 0).scale(1, 1.3, 1).translate(x!, y!, z!), "#F2A61F")),
  ],
  // The red K6 phone box: crown roof, panes on every side, a TELEPHONE strip (text mesh).
  phonebox: () => [
    box(1, 2.4, 1, 0, 1.2, 0, "#C8102E"),
    box(1.08, 0.25, 1.08, 0, 2.5, 0, "#A50D25"),
    paint(new CylinderGeometry(0.1, 0.55, 0.2, 4).rotateY(Math.PI / 4).translate(0, 2.72, 0), "#A50D25"),
    ...[0, 1, 2, 3].map((i) => box(0.62, 1.3, 0.02, 0, 1.35, 0.51, "#DCE8EE").rotateY((i * Math.PI) / 2)),
  ],
  // The pillar post box.
  postbox: () => [
    paint(new CylinderGeometry(0.3, 0.3, 1.3, 12).translate(0, 0.65, 0), "#C8102E"),
    paint(new CylinderGeometry(0.34, 0.34, 0.12, 12).translate(0, 1.35, 0), "#A50D25"),
    paint(new IcosahedronGeometry(0.3, 1).scale(1, 0.4, 1).translate(0, 1.42, 0), "#A50D25"),
    box(0.32, 0.05, 0.05, 0, 1.05, 0.3, "#1E1E22"),
    box(0.7, 0.1, 0.7, 0, 0.05, 0, "#1E1E22"),
  ],
  // The finger signpost (its three names are on the text mesh).
  fingerpost: () => [
    paint(new CylinderGeometry(0.08, 0.1, 3, 8).translate(0, 1.5, 0), "#F4F4F0"),
    paint(new IcosahedronGeometry(0.12, 0).translate(0, 3.05, 0), "#1E1E22"),
    ...FINGERS.map(([y, a]) => box(1.6, 0.3, 0.06, 0.8, y, 0, "#F4F4F0").rotateY(a)),
  ],
  // The takeaway: cream walls, a red awning, a lit counter (its board is on the text mesh).
  parmo: () => [
    box(3, 2.8, 2.6, 0, 1.4, 0, "#E9DFC8"),
    box(1.8, 1, 0.05, 0, 1.4, 1.31, "#FFE6A8"),
    box(3.1, 0.12, 0.9, 0, 2.3, 1.7, "#C8372D"),
    box(3.1, 0.6, 0.12, 0, 2.95, 1.32, "#26303B"),
    box(0.8, 1.9, 0.05, -1, 0.95, 1.31, "#6B4A2E"),
  ],
  // A row of terraced brick houses: slate roofs, white doors, chimneys.
  terrace: () =>
    [-4.8, -1.6, 1.6, 4.8].flatMap((x, i) => [
      box(3.15, 5, 6, x, 2.5, 0, i % 2 ? "#8E3B2E" : "#9A4434"),
      paint(new CylinderGeometry(0.01, 3.4, 1.6, 4, 1).rotateY(Math.PI / 4).scale(0.66, 1, 1.25).translate(x, 5.8, 0), "#3E444C"),
      box(0.9, 1.9, 0.06, x - 0.7, 0.95, 3.01, ["#F4F4F0", "#1F3F7A", "#2F6B3A", "#C8372D"][i]!),
      box(0.9, 1, 0.05, x + 0.7, 1.6, 3.01, "#2A3340"),
      box(0.9, 1, 0.05, x - 0.7, 3.6, 3.01, "#2A3340"),
      box(0.9, 1, 0.05, x + 0.7, 3.6, 3.01, "#2A3340"),
      box(0.5, 1, 0.5, x + 1.2, 6.6, -1, "#7A3428"),
    ]),
  // The mannequin on its bench: pink wig, a phone up, a can in the other hand, the parmo box beside.
  mannequin: () => [
    box(1.8, 0.08, 0.5, 0, 0.48, 0, "#7A5634"),
    box(1.8, 0.45, 0.06, 0, 0.8, -0.24, "#7A5634"),
    ...[-0.8, 0.8].map((x) => box(0.08, 0.48, 0.45, x, 0.24, 0, "#2B2F36")),
    box(0.4, 0.55, 0.25, 0.1, 0.82, -0.05, "#E9D3C0"),
    box(0.36, 0.14, 0.45, 0.1, 0.55, 0.2, "#3A4250"),
    ...[-0.0, 0.2].map((x) => box(0.12, 0.45, 0.12, x, 0.3, 0.42, "#3A4250")),
    paint(new IcosahedronGeometry(0.14, 1).translate(0.1, 1.24, -0.03), "#E9D3C0"),
    paint(new IcosahedronGeometry(0.19, 1).scale(1, 1.2, 1).translate(0.1, 1.3, -0.08), "#FF6FB5"),
    box(0.07, 0.3, 0.07, -0.13, 1.05, 0.1, "#E9D3C0"),
    box(0.06, 0.12, 0.02, -0.11, 1.22, 0.12, "#1E1E22"),
    paint(new CylinderGeometry(0.035, 0.035, 0.12, 8).translate(0.33, 0.75, 0.15), "#C8102E"),
    box(0.3, 0.1, 0.3, 0.6, 0.57, 0.02, "#F4F4F0"),
  ],
  // A small Transporter Bridge: two lattice towers, the high girder, the gondola on its cables.
  transporter: () => [
    ...[-5, 5].flatMap((x) => [box(0.25, 8, 0.25, x - 0.3, 4, -0.45, "#2E5C8A"), box(0.25, 8, 0.25, x + 0.3, 4, 0.45, "#2E5C8A"), box(0.25, 8, 0.25, x - 0.3, 4, 0.45, "#2E5C8A"), box(0.25, 8, 0.25, x + 0.3, 4, -0.45, "#2E5C8A")]),
    box(11, 0.6, 1.2, 0, 8.1, 0, "#2E5C8A"),
    box(11, 0.15, 0.15, 0, 7.4, 0, "#2E5C8A"),
    ...[-0.5, 0.5].map((x) => box(0.04, 5.4, 0.04, x, 4.9, 0, "#1E1E22")),
    box(2.2, 0.5, 2, 0, 2, 0, "#3A4250"),
    box(2.2, 0.08, 2, 0, 2.3, 0, "#9AA3AD"),
  ],
};

/** The finger signpost's arms: height and the way each points. */
const FINGERS: [number, number][] = [[2.6, 0.5], [2.25, 2.3], [1.9, -1.5]];
/** Text labels: an atlas row each (see ATLAS), and where they sit on a piece. */
const LABELS: { kind: DecorKind; row: number; w: number; h: number; place: (g: BufferGeometry) => BufferGeometry }[] = [
  ...["Hartlepool", "Peterlee", "Middlesbrough"].flatMap((_, i) => {
    const [y, a] = FINGERS[i]!;
    return [0.032, -0.032].map((z) => ({ kind: "fingerpost" as const, row: i, w: 1.4, h: 0.26, place: (g: BufferGeometry) => (z < 0 ? g.rotateY(Math.PI) : g).translate(0.85, y, z).rotateY(a) }));
  }),
  { kind: "parmo", row: 3, w: 2.9, h: 0.5, place: (g) => g.translate(0, 2.95, 1.39) },
  ...[0, 1, 2, 3].map((i) => ({ kind: "phonebox" as const, row: 4, w: 0.9, h: 0.2, place: (g: BufferGeometry) => g.translate(0, 2.25, 0.55).rotateY((i * Math.PI) / 2) })),
];
const ATLAS = ["Hartlepool", "Peterlee", "Middlesbrough", "CHICKEN PARMO", "TELEPHONE"];
const ROW = 64;
function atlasTexture(): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = ROW * ATLAS.length;
  const c = canvas.getContext("2d");
  if (!c) return null;
  ATLAS.forEach((text, i) => {
    const dark = i >= 3;
    c.fillStyle = dark ? (i === 3 ? "#26303B" : "#A50D25") : "#F4F4F0";
    c.fillRect(0, i * ROW, 512, ROW);
    c.fillStyle = dark ? "#FFFFFF" : "#1E1E22";
    c.font = `bold ${i === 3 ? 44 : 40}px system-ui, sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, 256, i * ROW + ROW / 2 + 2);
  });
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  return t;
}

const material = new MeshStandardMaterial({ vertexColors: true, flatShading: true });

/**
 * The two set-dressing corners (M6; layout in corners.ts): each one merged mesh (plus the
 * Teesside signs' text), drawn only when you're near.
 */
export function Corners() {
  const corners = useMemo(() => {
    const texture = atlasTexture();
    const textMaterial = texture ? new MeshBasicMaterial({ map: texture, side: DoubleSide }) : null;
    return (["philippines", "teesside"] as Corner[]).flatMap((corner) => {
      const pieces = PLAN.decor.filter((d) => d.corner === corner);
      if (!pieces.length) return [];
      const at = (g: BufferGeometry, d: (typeof pieces)[number]) => g.rotateY(d.yaw).translate(d.position[0], 0, d.position[2]);
      const solid = mergeGeometries(pieces.flatMap((d) => MODELS[d.kind]().map((g) => at(g, d))));
      solid.computeVertexNormals();
      const labels = pieces.flatMap((d) =>
        LABELS.filter((l) => l.kind === d.kind).map((l) => {
          const g = new PlaneGeometry(l.w, l.h);
          const uv = g.getAttribute("uv");
          for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (l.row + 1 - uv.getY(i)) / ATLAS.length);
          g.deleteAttribute("normal");
          return at(l.place(g), d);
        }),
      );
      const text = labels.length ? mergeGeometries(labels) : null;
      const center: [number, number, number] = [pieces.reduce((a, d) => a + d.position[0], 0) / pieces.length, 0, pieces.reduce((a, d) => a + d.position[2], 0) / pieces.length];
      return [{ corner, solid, text, center, textMaterial }];
    });
  }, []);
  return (
    <>
      {corners.map((c) => (
        <NearOnly key={c.corner} at={c.center} radius={70}>
          <mesh name={`corner-${c.corner}`} geometry={c.solid} material={material} castShadow receiveShadow />
          {c.text && c.textMaterial && <mesh geometry={c.text} material={c.textMaterial} />}
        </NearOnly>
      ))}
    </>
  );
}
