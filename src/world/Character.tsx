import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useAnimations, useGLTF } from "@react-three/drei";
import { LoopRepeat, MeshStandardMaterial, Vector3, type AnimationAction, type Group, type Mesh } from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { ANIMS, FIGHT_ANIMS, SCALE } from "./Avatar";

const FADE = 0.12;
const Y_AXIS = new Vector3(0, 1, 0);

/** What they're doing this frame: where, facing which way, which clip (scrubbed or looping), turned into a roll. */
export type CharacterPose = {
  at: [number, number, number];
  /** Heading (radians about +Y; 0 faces +Z). */
  heading: number;
  clip: string;
  progress?: number;
  turn?: number;
  /** Which of the character's tools is in hand (a mesh name; default: the first). */
  tool?: string;
  visible: boolean;
  /** 0..1: fades the whole character (a blink, a rewind); 1 or absent: solid. */
  opacity?: number;
  /** 0..1: a hit's white flash. */
  flash?: number;
};

/**
 * A character of ours on the avatar's skeleton (Mira, Kairo: scripts/build-painter.ts,
 * build-duelist.ts), so it plays the avatar's clips. `pose` is read every frame (the fight's
 * rules say what they're doing); the clip crossfades, or is scrubbed when the pose gives a
 * progress. `tools` are the meshes held one at a time. Loaded lazily (mount under Suspense).
 */
export function Character({ url, size, body: bodyMesh, tools: toolNames, pose }: { url: string; size: number; body: string; tools: string[]; pose: () => CharacterPose }) {
  const gltf = useGLTF(url, false, true);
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
      mesh.material = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: old.roughness ?? 0.85, metalness: 0, transparent: true });
      mesh.castShadow = mesh.name === bodyMesh;
      mesh.frustumCulled = false;
    });
    return copy;
  }, [gltf, bodyMesh]);
  const tools = useMemo(() => toolNames.map((n) => [n, model.getObjectByName(n)] as const), [model, toolNames]);
  const materials = useMemo(() => {
    const out: MeshStandardMaterial[] = [];
    model.traverse((o) => void ((o as Mesh).isMesh && out.push((o as Mesh).material as MeshStandardMaterial)));
    return out;
  }, [model]);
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
    const tool = p.tool ?? toolNames[0];
    for (const [name, o] of tools) if (o) o.visible = name === tool;
    const opacity = p.opacity ?? 1;
    const flash = (p.flash ?? 0) * 0.7;
    for (const m of materials) {
      m.opacity = opacity;
      m.depthWrite = opacity > 0.99;
      m.emissive.setScalar(flash);
    }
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
      <group ref={body} scale={SCALE * size}>
        <primitive object={model} />
      </group>
    </group>
  );
}

