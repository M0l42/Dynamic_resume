import { BufferAttribute, Color, ShaderMaterial, UniformsLib, UniformsUtils, type BufferGeometry } from "three";
import { PALETTE } from "./Environment";

/**
 * Synchronized DOOH screens: several physical screens driven as one display (video
 * walls, the ring screen, the billboard), the way Cenareo's players were synced.
 * Every vertex carries `aScreen` = (meters across the whole display, meters up, total
 * width), so slides wipe across bezels and a shape travels from screen to screen.
 * One shared material and one clock: the content stays in step everywhere.
 */

const SLIDES = [PALETTE.career, PALETTE.workshop, PALETTE.skyCool, PALETTE.hobby].map((c) => new Color(c));

export const syncScreenMaterial = new ShaderMaterial({
  fog: true,
  uniforms: UniformsUtils.merge([
    UniformsLib.fog,
    { uTime: { value: 0 }, uSlides: { value: SLIDES }, uInk: { value: new Color(PALETTE.slate) } },
  ]),
  vertexShader: /* glsl */ `
    attribute vec3 aScreen;
    varying vec3 vScreen;
    #include <fog_pars_vertex>
    void main() {
      vScreen = aScreen;
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    uniform vec3 uSlides[4];
    uniform vec3 uInk;
    varying vec3 vScreen;
    #include <fog_pars_fragment>
    vec3 slide(float i) {
      int k = int(mod(i, 4.0));
      return k == 0 ? uSlides[0] : k == 1 ? uSlides[1] : k == 2 ? uSlides[2] : uSlides[3];
    }
    void main() {
      float width = vScreen.z;
      float period = 6.0;
      float n = floor(uTime / period);
      float p = fract(uTime / period);
      // A diagonal wipe to the next slide, across the whole display, bezels and all.
      float edge = smoothstep(0.0, 0.35, p) * (width + 4.0) - 2.0;
      vec3 color = (vScreen.x + vScreen.y * 0.5) < edge ? slide(n + 1.0) : slide(n);
      // A disc that travels from screen to screen: proof the players are in sync.
      float x = mix(-1.5, width + 1.5, p);
      float d = length(vec2(vScreen.x - x, vScreen.y - 1.0 - 0.25 * sin(p * 6.2832)));
      color = mix(color, uInk, 1.0 - smoothstep(0.55, 0.6, d));
      // Soft scanlines, so it reads as a lit screen up close.
      color *= 0.92 + 0.08 * sin(vScreen.y * 60.0);
      gl_FragColor = vec4(color, 1.0);
      #include <fog_fragment>
    }`,
});

/**
 * Adds `aScreen` to a display's merged geometry. "flat": x runs across (video wall,
 * billboard; both faces show the same image). "ring": x runs around the circumference.
 */
export function addScreenCoords(g: BufferGeometry, mode: "flat" | "ring", center: [number, number] = [0, 0]): BufferGeometry {
  const pos = g.getAttribute("position");
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  const across = (i: number) => {
    if (mode === "flat") return pos.getX(i);
    const angle = Math.atan2(pos.getX(i) - center[0], pos.getZ(i) - center[1]) + Math.PI;
    const r = Math.hypot(pos.getX(i) - center[0], pos.getZ(i) - center[1]);
    return angle * r;
  };
  for (let i = 0; i < pos.count; i++) {
    minX = Math.min(minX, across(i));
    maxX = Math.max(maxX, across(i));
    minY = Math.min(minY, pos.getY(i));
  }
  const data = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) data.set([across(i) - minX, pos.getY(i) - minY, maxX - minX], i * 3);
  g.setAttribute("aScreen", new BufferAttribute(data, 3));
  return g;
}
