import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, CylinderGeometry, MeshBasicMaterial, MeshStandardMaterial, type Group, type Mesh } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bodies } from "../../core/bodies";
import { useGame } from "../../core/store";
import { NearOnly } from "../../world/NearOnly";
import type { Toy } from "../../world/worldPlan";
import { shredderLayout } from "./layout";
import { DROP_TIME, SHRED_TIME, init, leds, step, type Machine } from "./logic";

// A roller: a shaft with a stack of cutting discs, along z (built along y, then laid down).
const roller = (length: number) =>
  mergeGeometries([
    new CylinderGeometry(0.07, 0.07, length, 8),
    ...Array.from({ length: Math.floor(length / 0.14) }, (_, i) => new CylinderGeometry(0.13, 0.13, 0.05, 10).translate(0, -length / 2 + 0.1 + i * 0.14, 0)),
  ]).rotateX(Math.PI / 2);

const rollerMaterial = new MeshStandardMaterial({ color: "#C9B26A", metalness: 0.3, roughness: 0.5, flatShading: true });
const gantryMaterial = new MeshStandardMaterial({ color: "#B9BEC6", flatShading: true });
const headMaterial = new MeshStandardMaterial({ color: "#2F5FD0", flatShading: true });
const beamMaterial = new MeshBasicMaterial({ color: "#FF3B30" });
const burnMaterial = new MeshBasicMaterial({ color: "#3A2A1E" });
const paperMaterial = new MeshStandardMaterial({ color: "#F4F1EA" });
const LED_COLORS = { green: "#3FD16B", blue: "#3B7BFF", red: "#E5392F" } as const;
const LED_ON = Object.values(LED_COLORS).map((c) => new Color(c));
const LED_OFF = new Color("#26282E");

/**
 * The shredder & laser cutter, running (see ./logic): E feeds it a sheet. The gantry homes,
 * the laser burns a cross, the quarters drop into the shredder, the rollers turn with the
 * blue LED on, and the basket fills until the red LED says it's full (E empties it). Its
 * box is static (world/Buildings: shredderParts); these are the moving parts.
 */
export function ShredderToy({ toy }: { toy: Toy }) {
  const b = toy.building!;
  const [w, h, d] = b.box.size;
  const floor = -h / 2;
  const L = useMemo(() => shredderLayout(w, d), [w, d]);
  const machine = useRef<Machine>(init());
  const pressed = useRef(false);
  const shown = useRef("");
  const rollers = useRef<(Mesh | null)[]>([]);
  const gantry = useRef<Group>(null);
  const beam = useRef<Mesh>(null);
  const cuts = useRef<(Mesh | null)[]>([]);
  const quarters = useRef<(Mesh | null)[]>([]);
  const ledMeshes = useRef<(Mesh | null)[]>([]);
  const rollerGeometry = useMemo(() => roller(L.bayDepth), [L]);
  const ledMaterials = useMemo(
    () => Object.values(LED_COLORS).map((c) => new MeshStandardMaterial({ color: c, emissive: new Color(c), emissiveIntensity: 0 })),
    [],
  );

  // E at its front: the InputRouter flips this toy's switch; any flip is a press.
  const flips = useGame((s) => s.toys[toy.id]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else pressed.current = true;
  }, [flips]);
  useEffect(() => () => {
    useGame.getState().setShredder(null);
    delete bodies.toyStates[toy.id];
  }, [toy.id]);

  useFrame((_, delta) => {
    const m = machine.current;
    step(m, Math.min(delta, 1 / 20), pressed.current);
    pressed.current = false;
    const key = `${m.phase}:${m.sheets}`;
    if (key !== shown.current) {
      shown.current = key;
      useGame.getState().setShredder({ phase: m.phase, sheets: m.sheets });
    }
    bodies.toyStates[toy.id] = { sheets: m.sheets, laserOn: m.laserOn ? 1 : 0, phase: ["idle", "homing", "cutting", "dropping", "shredding", "full"].indexOf(m.phase) };

    // Gantry and laser head over the sheet; the beam while it burns.
    const [hx, hz] = L.sheet(m.head[0], m.head[1]);
    if (gantry.current) gantry.current.position.set(hx, 0, 0);
    const head = gantry.current?.children[1];
    if (head) head.position.z = hz;
    if (beam.current) {
      beam.current.visible = m.laserOn;
      beam.current.position.set(hx, floor + L.bed + 0.12, hz);
    }
    // The burns: across at half height, then down the middle.
    const [x0, z0] = L.sheet(0, 0.5);
    const [cx] = L.sheet(0.5, 0);
    const [c0, c1] = cuts.current;
    const showSheet = m.phase === "homing" || m.phase === "cutting";
    if (c0) {
      c0.visible = showSheet && m.cuts[0] > 0;
      c0.scale.x = Math.max(1e-3, m.cuts[0] * L.bayWidth);
      c0.position.set(x0 + (m.cuts[0] * L.bayWidth) / 2, floor + L.bed + 0.012, z0);
    }
    if (c1) {
      c1.visible = showSheet && m.cuts[1] > 0;
      c1.scale.z = Math.max(1e-3, m.cuts[1] * L.bayDepth);
      c1.position.set(cx, floor + L.bed + 0.012, L.bayDepth / 2 - (m.cuts[1] * L.bayDepth) / 2);
    }
    // The sheet, as its four quarters: in the bay, then sliding into the shredder's slot.
    const drop = m.phase === "dropping" ? m.t / DROP_TIME : 0;
    quarters.current.forEach((q, i) => {
      if (!q) return;
      q.visible = showSheet || m.phase === "dropping";
      const [qx, qz] = L.sheet(i % 2 ? 0.75 : 0.25, i < 2 ? 0.25 : 0.75);
      const gap = m.cuts[0] >= 1 && m.cuts[1] >= 1 ? 0.03 : 0;
      const sx = qx + (i % 2 ? gap : -gap);
      q.position.set(sx + (L.slotX - sx) * drop, floor + L.bed + 0.008 + Math.sin(drop * Math.PI) * 0.4 - drop * 0.2, qz * (1 - drop * 0.5));
      q.scale.setScalar(1 - drop * 0.6);
    });
    // The rollers turn opposite ways while shredding.
    const spin = m.phase === "shredding" ? delta * 14 * Math.min(1, m.t / 0.2, (SHRED_TIME - m.t) / 0.2) : 0;
    rollers.current.forEach((r, i) => r && (r.rotation.z += i ? -spin : spin));
    // The status LEDs.
    const on = leds(m);
    [on.green, on.blue, on.red].forEach((lit, i) => {
      const material = ledMaterials[i]!;
      material.emissiveIntensity = lit ? 2 : 0;
      material.color.copy(lit ? LED_ON[i]! : LED_OFF);
    });
  });

  return (
    <NearOnly at={b.box.center}>
      <group position={b.box.center} rotation-y={b.box.yaw}>
        {[-1, 1].map((k, i) => (
          <mesh
            key={k}
            ref={(r) => void (rollers.current[i] = r)}
            geometry={rollerGeometry}
            material={rollerMaterial}
            position={[L.slotX + k * 0.14, floor + L.top - 0.02, 0]}
            castShadow
          />
        ))}
        <group ref={gantry}>
          <mesh material={gantryMaterial} position={[0, floor + L.bed + 0.32, 0]} castShadow>
            <boxGeometry args={[0.12, 0.08, L.bayDepth + 0.3]} />
          </mesh>
          <mesh material={headMaterial} position={[0, floor + L.bed + 0.3, 0]} castShadow>
            <boxGeometry args={[0.18, 0.24, 0.18]} />
          </mesh>
        </group>
        <mesh ref={beam} material={beamMaterial} visible={false}>
          <boxGeometry args={[0.025, 0.24, 0.025]} />
        </mesh>
        <mesh ref={(r) => void (cuts.current[0] = r)} material={burnMaterial}>
          <boxGeometry args={[1, 0.004, 0.03]} />
        </mesh>
        <mesh ref={(r) => void (cuts.current[1] = r)} material={burnMaterial}>
          <boxGeometry args={[0.03, 0.004, 1]} />
        </mesh>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} ref={(r) => void (quarters.current[i] = r)} material={paperMaterial} visible={false} receiveShadow>
            <boxGeometry args={[L.bayWidth / 2 - 0.02, 0.01, L.bayDepth / 2 - 0.02]} />
          </mesh>
        ))}
        {ledMaterials.map((material, i) => (
          <mesh
            key={i}
            ref={(r) => void (ledMeshes.current[i] = r)}
            material={material}
            position={[L.bayX - 0.3 + i * 0.3, floor + 1.2, b.front * (d / 2 + 0.03)]}
          >
            <sphereGeometry args={[0.07, 10, 8]} />
          </mesh>
        ))}
      </group>
    </NearOnly>
  );
}
