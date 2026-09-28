import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { PALETTE } from "./Environment";
import { CAR_PARK, WALL } from "./layout";

/**
 * M0 controller lab: flat ground, a road for the car, a climbing wall with a ledge,
 * and a signpost. Colliders here are the always-loaded core collision layer (2A).
 */
export function Graybox() {
  return (
    <>
      <RigidBody type="fixed" colliders={false} name="ground">
        <CuboidCollider args={[120, 0.5, 120]} position={[0, -0.5, 0]} />
        <mesh rotation-x={-Math.PI / 2} receiveShadow>
          <circleGeometry args={[120, 48]} />
          <meshStandardMaterial color={PALETTE.terrain} flatShading />
        </mesh>
      </RigidBody>

      {/* Career road: runs west from the car park. Visual only; it sits on the ground collider. */}
      <mesh rotation-x={-Math.PI / 2} position={[CAR_PARK.position[0] - 40, 0.01, 0]} receiveShadow>
        <planeGeometry args={[90, 6]} />
        <meshStandardMaterial color="#B9A58C" />
      </mesh>

      <RigidBody type="fixed" colliders="cuboid" name="wall">
        <mesh position={WALL.center} castShadow receiveShadow>
          <boxGeometry args={WALL.size} />
          <meshStandardMaterial color={PALETTE.rock} flatShading />
        </mesh>
        <mesh position={WALL.ledge.center} castShadow receiveShadow>
          <boxGeometry args={WALL.ledge.size} />
          <meshStandardMaterial color={PALETTE.rock} flatShading />
        </mesh>
      </RigidBody>

      <Signpost />
    </>
  );
}

// Text labels need a self-hosted font (drei <Text> fetches one from a CDN by default); they land
// with the M1 signposting pass, since zones must never be told apart by color alone (D12).
function Signpost() {
  const arms: { label: string; rotation: number; y: number; color: string }[] = [
    { label: "Career", rotation: Math.PI, y: 2.4, color: PALETTE.career },
    { label: "Climb", rotation: Math.PI / 2, y: 2.0, color: PALETTE.hobby },
  ];
  return (
    <group position={[3, 0, -3]}>
      <mesh position={[0, 1.3, 0]} castShadow>
        <cylinderGeometry args={[0.08, 0.1, 2.6, 6]} />
        <meshStandardMaterial color="#6B5344" flatShading />
      </mesh>
      {arms.map((a) => (
        <group key={a.label} position={[0, a.y, 0]} rotation-y={a.rotation}>
          <mesh position={[0.75, 0, 0]} castShadow>
            <boxGeometry args={[1.4, 0.32, 0.06]} />
            <meshStandardMaterial color={a.color} flatShading />
          </mesh>
        </group>
      ))}
    </group>
  );
}
