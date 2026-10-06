import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useAnimations, useGLTF } from "@react-three/drei";
import { Color, LoopOnce, LoopRepeat, SRGBColorSpace, TextureLoader, type AnimationAction, type BufferAttribute, type Group, type Material, type Mesh, type MeshStandardMaterial } from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { bodies } from "../core/bodies";
import { useGame } from "../core/store";
import { useLook, type Look } from "../core/look";
import { Locomotion } from "./avatarMotion";

/**
 * The player's body: Quaternius' Universal Base Characters (CC0) with a hoodie, trousers and
 * shoes made by scripts/build-avatar.ts, animated with the Universal Animation Library clips
 * (the clip choice is world/avatarMotion.ts). The look (hair, skin, clothes colors) comes from
 * core/look.ts. Frame: the capsule's center at the origin, feet at -0.65, front toward local +Z.
 */
const BASE = `${import.meta.env.BASE_URL}models/`;
const MODEL = `${BASE}avatar.glb`;
const ANIMS = [`${BASE}avatar-anims-1.glb`, `${BASE}avatar-anims-2.glb`];
/** The model is 1.81 m tall; the walker's capsule is 1.3 m (feet at -0.65). */
const HEIGHT = 1.3;
const SCALE = HEIGHT / 1.81;
const FADE = 0.18;

const skinLoader = new TextureLoader();

const tint = new Color();

/**
 * Paints the clothes: one mesh, three garments (the build script's _REGION attribute says
 * which vertex belongs to which). Each vertex gets its garment's color times its stored shade
 * (ribbed hems are darker), kept in userData the first time.
 */
function paintClothes(mesh: Mesh, look: Look) {
  const geometry = mesh.geometry;
  const colors = geometry.getAttribute("color") as BufferAttribute;
  const region = (geometry.getAttribute("_region") ?? geometry.getAttribute("_REGION")) as BufferAttribute | undefined;
  if (!colors || !region) return;
  const shade = (mesh.userData.shade ??= Float32Array.from({ length: colors.count }, (_, i) => colors.getX(i))) as Float32Array;
  const garments = [look.hoodie, look.trousers, look.shoes];
  for (let i = 0; i < colors.count; i++) {
    tint.set(garments[Math.round(region.getX(i))] ?? look.hoodie);
    const k = shade[i]!;
    colors.setXYZ(i, tint.r * k, tint.g * k, tint.b * k);
  }
  colors.needsUpdate = true;
}

/** Applies the look to the cloned model: hairstyle, tints, clothes colors, skin texture. */
function applyLook(root: Group, look: Look) {
  const materials = new Map<string, MeshStandardMaterial>();
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const m = mesh.material as Material;
    if (m.name) materials.set(m.name, m as MeshStandardMaterial);
    if (/^Hair_/.test(o.name)) {
      o.visible = o.name === look.hair;
      (m as MeshStandardMaterial).color.set(look.hairTint);
    }
  });
  const clothes = root.getObjectByName("clothes") as Mesh | undefined;
  if (clothes) paintClothes(clothes, look);
  const skin = materials.get("skin");
  if (skin) {
    skinLoader.load(`${BASE}avatar/skin-${look.skin}.jpg`, (texture) => {
      // Same as the glTF's own textures: not flipped, sRGB.
      texture.flipY = false;
      texture.colorSpace = SRGBColorSpace;
      skin.map = texture;
      skin.needsUpdate = true;
    });
  }
}

export function Avatar() {
  const gltf = useGLTF(MODEL, false, true);
  const clips = [...useGLTF(ANIMS[0]!, false, true).animations, ...useGLTF(ANIMS[1]!, false, true).animations];
  const model = useMemo(() => {
    const copy = cloneSkinned(gltf.scene) as Group;
    copy.traverse((o) => {
      const mesh = o as Mesh;
      if (mesh.isMesh) {
        // Only the big pieces cast shadows: each caster is another draw call in the shadow pass.
        mesh.castShadow = /^(SuperHero|Sphere|clothes)/.test(mesh.name);
        // Skinned bounds follow the bind pose, not the animation: never cull by them.
        mesh.frustumCulled = false;
      }
    });
    return copy;
  }, [gltf]);
  const group = useRef<Group>(null);
  const { actions } = useAnimations(clips, group);
  const loco = useMemo(() => new Locomotion(), []);
  const current = useRef<AnimationAction | null>(null);
  const look = useLook((s) => s.look);

  useEffect(() => applyLook(model, look), [model, look]);

  useFrame((_, delta) => {
    const w = bodies.walker;
    if (!w) return;
    const v = w.body.linvel();
    const yaw = bodies.walkYaw;
    // Speed along the heading, so backing up (the body doesn't turn) reads as backing up.
    const forward = v.x * -Math.sin(yaw) + v.z * -Math.cos(yaw);
    const play = loco.update(Math.min(delta, 0.1), { forward, vy: v.y, carrying: useGame.getState().carrying !== null });
    const next = actions[play.clip];
    if (!next) return;
    if (next !== current.current) {
      next.reset().setLoop(play.once ? LoopOnce : LoopRepeat, Infinity);
      next.clampWhenFinished = play.once;
      if (current.current) next.crossFadeFrom(current.current, FADE, false);
      next.play();
      current.current = next;
    }
    next.timeScale = play.timeScale;
  });

  return (
    <group ref={group} position={[0, -HEIGHT / 2, 0]} scale={SCALE}>
      <primitive object={model} />
    </group>
  );
}

useGLTF.preload(MODEL, false, true);
ANIMS.forEach((url) => useGLTF.preload(url, false, true));
