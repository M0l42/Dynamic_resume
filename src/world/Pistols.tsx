import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { MeshStandardMaterial, Vector3, type Group } from "three";
import { bodies } from "../core/bodies";
import { holdInHand } from "./Arm";

const gunMaterial = new MeshStandardMaterial({ color: "#111214", roughness: 0.6, flatShading: true });
/** Arm directions while shooting (props' frame, -Z ahead): out in front, a touch apart. */
const AIM = { left: new Vector3(-0.16, 0, -1).normalize(), right: new Vector3(0.16, 0, -1).normalize() };
/** The pistols were modeled for a bigger body: shrunk to sit in this avatar's hand. */
const GUN_SCALE = 0.55;
/** The pistol's origin sits this far (props' frame) from the palm, so its grip (0.1 below the origin, scaled) is in the hand. */
const GUN_IN_HAND: [number, number, number] = [0, 0.1 * GUN_SCALE, -0.05 * GUN_SCALE];

/**
 * A pistol in each hand (the arsenal's pistols, the barrier fight). `aiming()` (asked every
 * frame) holds both arms out ahead; otherwise they hang and the guns ride in the hands. The
 * avatar draws the guns itself, skinned to its hands (`bodies.pistols` says which).
 * `leftArm: false` leaves the left arm to something else (the gauntlet, which aims itself).
 */
export function Pistols({ aiming, leftArm = true }: { aiming: () => boolean; leftArm?: boolean }) {
  const gunL = useRef<Group>(null);
  const gunR = useRef<Group>(null);
  const owns = useRef({ left: false, right: false });

  useEffect(() => {
    bodies.pistols = { left: leftArm, right: true };
    return () => {
      bodies.pistols = null;
      if (owns.current.left) bodies.armAim.left = null;
      if (owns.current.right) bodies.armAim.right = null;
    };
  }, [leftArm]);

  useFrame(() => {
    const aim = aiming();
    for (const side of ["left", "right"] as const) {
      const want = aim && (side === "right" || leftArm);
      if (want) {
        bodies.armAim[side] = AIM[side];
        owns.current[side] = true;
      } else if (owns.current[side]) {
        bodies.armAim[side] = null;
        owns.current[side] = false;
      }
    }
    // The avatar has its own pistols on the hand bones (they turn with the hands); these
    // stand in only while it isn't there.
    const own = !bodies.rig;
    for (const [ref, side, shown] of [[gunL, "left", leftArm], [gunR, "right", true]] as const) {
      const gun = ref.current;
      if (!gun) continue;
      gun.visible = own && shown;
      if (gun.visible) holdInHand(gun, side, GUN_IN_HAND);
    }
  });

  return (
    <>
      {[gunL, gunR].map((ref, i) => (
        <group key={i} ref={ref} scale={GUN_SCALE}>
          <mesh material={gunMaterial} position={[0, -0.1, 0.05]} rotation-x={-0.25} castShadow>
            <boxGeometry args={[0.1, 0.24, 0.13]} />
          </mesh>
          <mesh material={gunMaterial} position={[0, 0.04, -0.14]} castShadow>
            <boxGeometry args={[0.11, 0.12, 0.46]} />
          </mesh>
        </group>
      ))}
    </>
  );
}
