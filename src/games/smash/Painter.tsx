import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useAnimations, useGLTF } from "@react-three/drei";
import { LoopRepeat, MeshStandardMaterial, Vector3, type AnimationAction, type Group, type Mesh } from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { ANIMS, FIGHT_ANIMS, SCALE } from "../../world/Avatar";

const MODEL = `${import.meta.env.BASE_URL}models/painter.glb`;
/** A touch shorter than you. */
const SIZE = 0.94;
const FADE = 0.12;
const Y_AXIS = new Vector3(0, 1, 0);

/** What she's doing this frame: where, facing which way, which clip (scrubbed or looping), turned into a roll. */
export type PainterPose = {
  at: [number, number, number];
  /** Heading (radians about +Y; 0 faces +Z). */
  heading: number;
  clip: string;
  progress?: number;
  turn?: number;
  /** What's in her hand (default: the brush). */
  tool?: "brush" | "sprayer";
  visible: boolean;
};

/**
 * Mira, the street painter (scripts/build-painter.ts): a skinned character on the avatar's
 * skeleton, so she plays the avatar's clips. `pose` is read every frame (the fight's rules
 * say what she's doing); the clip crossfades, or is scrubbed when the pose gives a progress.
 * Loaded only when the arena is near (the fight mounts her under Suspense).
 */
export function Painter({ pose }: { pose: () => PainterPose }) {
  const gltf = useGLTF(MODEL, false, true);
  const a1 = useGLTF(ANIMS[0]!, false, true);
  const a2 = useGLTF(ANIMS[1]!, false, true);
  const f1 = useGLTF(FIGHT_ANIMS[0]!, false, true);
  const f2 = useGLTF(FIGHT_ANIMS[1]!, false, true);
  const clips = useMemo(() => [...a1.animations, ...a2.animations, ...f1.animations, ...f2.animations], [a1, a2, f1, f2]);
  const model = useMemo(() => {
    const copy = cloneSkinned(gltf.scene) as Group;
    copy.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      const old = mesh.material as MeshStandardMaterial;
      mesh.material = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: old.roughness ?? 0.85, metalness: 0 });
      mesh.castShadow = mesh.name === "PainterBody";
      mesh.frustumCulled = false;
    });
    return copy;
  }, [gltf]);
  const tools = useMemo(() => ({ brush: model.getObjectByName("PainterBrush"), sprayer: model.getObjectByName("PainterSprayer") }), [model]);
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const { actions } = useAnimations(clips, body);
  const current = useRef<AnimationAction | null>(null);

  useEffect(() => () => model.traverse((o) => ((o as Mesh).isMesh ? ((o as Mesh).material as MeshStandardMaterial).dispose() : undefined)), [model]);

  useFrame(() => {
    const g = root.current;
    const b = body.current;
    if (!g || !b) return;
    const p = pose();
    g.visible = p.visible;
    g.position.set(...p.at);
    g.rotation.set(0, p.heading, 0);
    b.quaternion.setFromAxisAngle(Y_AXIS, p.turn ?? 0);
    if (tools.brush) tools.brush.visible = p.tool !== "sprayer";
    if (tools.sprayer) tools.sprayer.visible = p.tool === "sprayer";
    const next = actions[p.clip] ?? actions.Idle_Loop;
    if (!next) return;
    // A new clip, or the same one no longer in the mixer: when the clip list changes (the fight
    // clips arriving), drei stops and uncaches every action, and holding on to one left a T-pose.
    if (next !== current.current || !next.isScheduled()) {
      next.reset().setLoop(LoopRepeat, Infinity);
      if (current.current && current.current !== next && current.current.isScheduled()) next.crossFadeFrom(current.current, FADE, false);
      next.play();
      current.current = next;
    }
    next.timeScale = p.progress === undefined ? 1 : 0;
    if (p.progress !== undefined) next.time = Math.min(p.progress, 0.999) * next.getClip().duration;
  });

  return (
    <group ref={root}>
      <group ref={body} scale={SCALE * SIZE}>
        <primitive object={model} />
      </group>
    </group>
  );
}

