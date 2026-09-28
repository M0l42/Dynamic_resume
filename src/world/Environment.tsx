import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BackSide, Color, type DirectionalLight } from "three";
import { bodies } from "../core/bodies";

/**
 * Golden-hour diorama (DESIGN.md, D10): low warm key light from the west, cool fill,
 * fog tinted toward the horizon, sky grading from apricot to dusty blue.
 */
export const PALETTE = {
  skyWarm: "#F2B880",
  skyCool: "#7FA7C9",
  terrain: "#8FA876",
  rock: "#5B6272",
  snow: "#EEF1F4",
  career: "#FFF4D6",
  workshop: "#C8743A",
  hobby: "#D6453D",
  slate: "#2B303A",
} as const;

function Sky() {
  const uniforms = useMemo(
    () => ({ warm: { value: new Color(PALETTE.skyWarm) }, cool: { value: new Color(PALETTE.skyCool) } }),
    [],
  );
  return (
    <mesh scale={400} renderOrder={-1}>
      <sphereGeometry args={[1, 32, 16]} />
      <shaderMaterial
        side={BackSide}
        depthWrite={false}
        fog={false}
        uniforms={uniforms}
        vertexShader={`varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`}
        fragmentShader={`uniform vec3 warm; uniform vec3 cool; varying vec3 vDir;
          void main(){ float t = smoothstep(-0.05, 0.55, vDir.y); gl_FragColor = vec4(mix(warm, cool, t), 1.0); }`}
      />
    </mesh>
  );
}

/** Half-size (m) of the square the sun's shadow map covers, centered on the player. */
const SHADOW_HALF = 40;
const SHADOW_MAP = 2048;
/** Sun direction: low, from the west (golden hour). Offset from the target, in meters. */
const SUN_OFFSET = { x: -40, y: 18, z: 10 };
/** One shadow-map texel in world meters; the sun moves in whole texels so edges don't shimmer. */
const TEXEL = (SHADOW_HALF * 2) / SHADOW_MAP;
const snap = (v: number) => Math.round(v / TEXEL) * TEXEL;

/**
 * The shadow-casting sun follows the player. A fixed light only shadows an 80 m square
 * around spawn, so shadows vanished once you walked or drove ~40 m away.
 */
function Sun() {
  const ref = useRef<DirectionalLight>(null);
  useFrame(() => {
    const light = ref.current;
    if (!light) return;
    const x = snap(bodies.focus.x);
    const z = snap(bodies.focus.z);
    light.target.position.set(x, 0, z);
    light.target.updateMatrixWorld();
    light.position.set(x + SUN_OFFSET.x, SUN_OFFSET.y, z + SUN_OFFSET.z);
    bodies.shadowCenter.set(x, 0, z);
  });
  return (
    <directionalLight
      ref={ref}
      position={[SUN_OFFSET.x, SUN_OFFSET.y, SUN_OFFSET.z]}
      color="#FFD2A1"
      intensity={2.2}
      castShadow
      shadow-mapSize={[SHADOW_MAP, SHADOW_MAP]}
      shadow-camera-left={-SHADOW_HALF}
      shadow-camera-right={SHADOW_HALF}
      shadow-camera-top={SHADOW_HALF}
      shadow-camera-bottom={-SHADOW_HALF}
      shadow-camera-far={120}
      shadow-bias={-0.0005}
    />
  );
}

export function Environment() {
  return (
    <>
      <Sky />
      <fog attach="fog" args={[PALETTE.skyWarm, 40, 170]} />
      {/* Cool sky fill keeps shadows blue-slate rather than black (golden hour, D10). */}
      <hemisphereLight args={[PALETTE.skyCool, PALETTE.terrain, 3.4]} />
      <Sun />
    </>
  );
}
