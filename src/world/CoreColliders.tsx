import { BallCollider, ConvexHullCollider, CuboidCollider, CylinderCollider, RigidBody } from "@react-three/rapier";
import { BOULDERS, boulderVertices } from "./boulders";
import { MountainColliders } from "./MountainMesh";
import { PLAN } from "./plan";
import { RIM, SIGNPOST_POSITION, VALLEY_CENTER, gatePostColliders, signCollider, toyButtonCollider, type Box } from "./worldPlan";

const GROUND_HALF = RIM.radius + 90;
import { hillCenter } from "./hills";

/**
 * The always-loaded collision layer (eng review 2A): ground, every building box, totems,
 * signs, gate posts, the hills, props, secrets, and the mountain with its climbing wall, for the whole world.
 * It's a few KB, so a car can never outrun a zone and fall through the map, even when
 * zone visuals stream in later (M2+).
 */
/** Signs, gate posts and toy buttons: solid, but not part of the plan's layout colliders (they sit by the road on purpose). */
const DRESSING: Box[] = [
  ...PLAN.exhibits.filter((e) => e.kind !== "secret").map(signCollider),
  ...PLAN.towns.flatMap(gatePostColliders),
  ...PLAN.toys.flatMap((t) => toyButtonCollider(t) ?? []),
];

export function CoreColliders() {
  return (
    <RigidBody type="fixed" colliders={false} name="core-colliders">
      <CuboidCollider args={[GROUND_HALF, 0.5, GROUND_HALF]} position={[VALLEY_CENTER[0], -0.5, VALLEY_CENTER[2]]} />
      {[...PLAN.colliders.filter((b) => !b.walkable), ...DRESSING].map((b, i) => (
        <CuboidCollider
          key={i}
          args={[b.size[0] / 2, b.size[1] / 2, b.size[2] / 2]}
          position={b.center}
          rotation={[0, b.yaw, 0]}
        />
      ))}
      <CylinderCollider args={[1.7, 0.15]} position={[SIGNPOST_POSITION[0], 1.7, SIGNPOST_POSITION[2]]} />
      {[...PLAN.hills, ...PLAN.rim].map((h, i) => (
        <BallCollider key={`hill-${i}`} args={[h.radius]} position={hillCenter(h)} />
      ))}
      {BOULDERS.map((b) => (
        // The same hull as the mesh: the flat top is walkable once you've topped out.
        <ConvexHullCollider key={b.id} args={[new Float32Array(boulderVertices(b).flat())]} />
      ))}
      {PLAN.props.map((p, i) =>
        p.kind === "boulder" ? null : p.kind === "tree" ? (
          // Trunk only: the crown is above head height.
          <CylinderCollider key={`prop-${i}`} args={[p.size * 0.9, p.size * 0.22]} position={[p.position[0], p.position[1] + p.size * 0.9, p.position[2]]} />
        ) : (
          <BallCollider key={`prop-${i}`} args={[p.size * 0.8]} position={[p.position[0], p.size * 0.3, p.position[2]]} />
        ),
      )}
      {PLAN.exhibits
        .filter((e) => e.kind === "secret")
        .map((e) => (
          <CylinderCollider key={e.id} args={[0.3, 0.8]} position={[e.position[0], 0.3, e.position[2]]} />
        ))}
      <MountainColliders />
    </RigidBody>
  );
}
