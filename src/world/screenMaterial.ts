import { BufferAttribute, Color, ShaderMaterial, UniformsLib, UniformsUtils, type BufferGeometry, type Texture } from "three";
import { PALETTE } from "./Environment";

/**
 * Every DOOH screen in the world shares this one material (8A, 13A-perf): totems, facade
 * and built-in screens, the towers' video walls, the ring and the billboard.
 *
 * - Content: slides pre-drawn into one atlas texture (render/slides.ts). A screen picks the
 *   landscape or portrait deck by its shape, crops the slide to fit ("cover"), and very
 *   wide displays (the ring) repeat it around.
 * - Timing: one clock for all. Single screens carry a phase so the city isn't uniform;
 *   synced displays (video walls, ring, billboard) share phase 0 and play one image across
 *   all their panels, the way Cenareo's synced players acted as one.
 * - Until the atlas is drawn (fonts loading), screens show a warm color cycle.
 * - Footage (M3, the Sonic agent's button): a video texture takes over every screen at
 *   once, cover-cropped the same way, until it's switched off.
 * - A website's building (M3) shows its own site instead of the slides: a full-page capture,
 *   fit to the screen's width and scrolled down and back up like someone browsing it
 *   (pageScreenMaterial: the same program, sharing every other uniform).
 *
 * Per vertex: aScreen = (meters across the display, meters up, display width) and
 * aScreenInfo = (display height, phase in seconds).
 */

const FALLBACK = [PALETTE.career, PALETTE.workshop, PALETTE.skyCool, PALETTE.hobby].map((c) => new Color(c));
export const SLIDE_SECONDS = 7;

const uniforms = UniformsUtils.merge([
    UniformsLib.fog,
    {
      uTime: { value: 0 },
      uAtlas: { value: null },
      uReady: { value: 0 },
      uFallback: { value: FALLBACK },
      uPeriod: { value: SLIDE_SECONDS },
      uVideo: { value: null },
      uVideoOn: { value: 0 },
      uVideoAspect: { value: 16 / 9 },
      uPage: { value: null },
      uPageAspect: { value: 1 },
      uHasPage: { value: 0 },
    },
  ]);
const shaders = {
  vertexShader: /* glsl */ `
    attribute vec3 aScreen;
    attribute vec2 aScreenInfo;
    varying vec3 vScreen;
    varying vec2 vInfo;
    #include <fog_pars_vertex>
    void main() {
      vScreen = aScreen;
      vInfo = aScreenInfo;
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    uniform float uPeriod;
    uniform sampler2D uAtlas;
    uniform float uReady;
    uniform vec3 uFallback[4];
    uniform sampler2D uVideo;
    uniform float uVideoOn;
    uniform float uVideoAspect;
    uniform sampler2D uPage;
    uniform float uPageAspect;
    uniform float uHasPage;
    varying vec3 vScreen;
    varying vec2 vInfo;
    #include <fog_pars_fragment>

    // Mirrors cellRect() in render/slides.ts, in UV space (y up): landscape cells fill the
    // top half (2 x 2, 1024 x 512), portrait cells the bottom half (4 x 1, 400 x 1024).
    const float PORTRAIT_W = 400.0 / 2048.0;
    vec2 cellUv(float index, bool portrait, vec2 uv) {
      float i = mod(index, 4.0);
      if (portrait) return vec2(i * PORTRAIT_W + uv.x * PORTRAIT_W, uv.y * 0.5);
      float col = mod(i, 2.0);
      float row = floor(i / 2.0);
      return vec2(col * 0.5 + uv.x * 0.5, 1.0 - (row + 1.0) * 0.25 + uv.y * 0.25);
    }

    vec3 fallback(float n) {
      int k = int(mod(n, 4.0));
      return k == 0 ? uFallback[0] : k == 1 ? uFallback[1] : k == 2 ? uFallback[2] : uFallback[3];
    }

    // Video textures upload their sRGB bytes as-is (three.js only decodes them for its own
    // materials): back to linear here, so colorspace_fragment's encode doesn't wash them out.
    vec3 videoToLinear(vec3 c) {
      return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
    }

    // A full-page capture, fit to the screen's width, scrolled down and back up. Periods in
    // seconds: a pause on the top, a slow read down, a pause, a quick scroll back.
    vec3 page(vec2 uv, float aspect, float t) {
      float visible = uPageAspect / aspect; // the share of the page's height on screen
      if (visible >= 1.0) return texture2D(uPage, vec2(0.5 + (uv.x - 0.5) / visible, uv.y)).rgb;
      float c = mod(t, 26.0);
      float scroll = (1.0 - visible) * (smoothstep(3.0, 18.0, c) - smoothstep(21.0, 24.0, c));
      return texture2D(uPage, vec2(uv.x, 1.0 - scroll - (1.0 - uv.y) * visible)).rgb;
    }

    void main() {
      float width = max(vScreen.z, 0.001);
      float height = max(vInfo.x, 0.001);
      float aspect = width / height;
      vec2 screenUv = clamp(vec2(vScreen.x / width, vScreen.y / height), 0.0, 1.0);
      bool video = uVideoOn > 0.5;
      bool portrait = !video && aspect < 0.8;
      float cellAspect = video ? uVideoAspect : portrait ? 400.0 / 1024.0 : 2.0;
      vec2 uv = vec2(vScreen.x / width, vScreen.y / height);
      // Very wide displays (the ring) repeat the slide around instead of cropping it thin.
      float tiles = aspect > cellAspect * 1.8 ? floor(aspect / cellAspect + 0.5) : 1.0;
      uv.x = fract(uv.x * tiles);
      float local = aspect / tiles;
      // Cover-fit the slide to the screen's shape (crop, never stretch).
      if (local > cellAspect) uv.y = 0.5 + (uv.y - 0.5) * (cellAspect / local);
      else uv.x = 0.5 + (uv.x - 0.5) * (local / cellAspect);
      uv = clamp(uv, 0.002, 0.998);

      float t = uTime + vInfo.y;
      float n = floor(t / uPeriod);
      float p = fract(t / uPeriod);
      // A quick diagonal wipe to the next slide at the start of each period.
      float edge = smoothstep(0.0, 0.08, p) * 1.3 - 0.15;
      float slide = (uv.x * 0.8 + uv.y * 0.2) < edge ? n + 1.0 : n;

      vec3 color = video ? videoToLinear(texture2D(uVideo, uv).rgb)
        : uHasPage > 0.5 ? page(screenUv, aspect, t)
        : uReady > 0.5 ? texture2D(uAtlas, cellUv(slide, portrait, uv)).rgb : fallback(slide);
      // Soft scanlines, so it reads as a lit screen up close.
      color *= 0.94 + 0.06 * sin(vScreen.y * 90.0);
      gl_FragColor = vec4(color, 1.0);
      // No tone mapping: screens are light sources, they should stay bright and saturated.
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
};

export const screenMaterial = new ShaderMaterial({ fog: true, uniforms, ...shaders });

/**
 * A website building's screens: its site's full-page capture (image aspect = width / height)
 * instead of the slides. Every other uniform is shared, so the clock and the Sonic footage
 * still reach it; the same shader code means the same compiled program.
 */
export function pageScreenMaterial(texture: Texture, aspect: number): ShaderMaterial {
  return new ShaderMaterial({
    fog: true,
    uniforms: { ...uniforms, uPage: { value: texture }, uPageAspect: { value: aspect }, uHasPage: { value: 1 } },
    ...shaders,
  });
}

export function setScreenAtlas(texture: Texture | null) {
  screenMaterial.uniforms.uAtlas!.value = texture;
  screenMaterial.uniforms.uReady!.value = texture ? 1 : 0;
}

/** Plays footage on every screen at once (a VideoTexture), or gives them back to the slides (null). */
export function setScreenVideo(texture: Texture | null, aspect = 16 / 9) {
  screenMaterial.uniforms.uVideo!.value = texture;
  screenMaterial.uniforms.uVideoOn!.value = texture ? 1 : 0;
  screenMaterial.uniforms.uVideoAspect!.value = aspect;
}

/**
 * Screen coordinates for a merged group of panels that plays as ONE display (video wall,
 * billboard, ring). "flat": x runs across (both billboard faces show the same image).
 * "ring": x runs around the circumference. Phase 0: synced displays are always in step.
 */
export function addScreenCoords(g: BufferGeometry, mode: "flat" | "ring", center: [number, number] = [0, 0]): BufferGeometry {
  const pos = g.getAttribute("position");
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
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
    maxY = Math.max(maxY, pos.getY(i));
  }
  const coords = new Float32Array(pos.count * 3);
  const info = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    coords.set([across(i) - minX, pos.getY(i) - minY, maxX - minX], i * 3);
    info.set([maxY - minY, 0], i * 2);
  }
  g.setAttribute("aScreen", new BufferAttribute(coords, 3));
  g.setAttribute("aScreenInfo", new BufferAttribute(info, 2));
  return g;
}

/**
 * Screen coordinates for one standalone panel (a box geometry, before it's moved into
 * place): x/y across its own face, with its own phase so neighbors don't flip together.
 */
export function addPanelCoords(g: BufferGeometry, phase: number, face: 1 | -1 = 1): BufferGeometry {
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const w = max.x - min.x;
  const h = max.y - min.y;
  const pos = g.getAttribute("position");
  const coords = new Float32Array(pos.count * 3);
  const info = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    // Seen from behind (face -1), "right" runs toward -X: flip so the image reads right.
    coords.set([face > 0 ? pos.getX(i) - min.x : max.x - pos.getX(i), pos.getY(i) - min.y, w], i * 3);
    info.set([h, phase], i * 2);
  }
  g.setAttribute("aScreen", new BufferAttribute(coords, 3));
  g.setAttribute("aScreenInfo", new BufferAttribute(info, 2));
  return g;
}

/**
 * Screen coordinates for flat panels that play as ONE display (a video wall; the
 * billboard's two faces), already placed in the display's frame: x spans the whole group,
 * read from each panel's visible side. Phase 0: synced displays are always in step.
 */
export function addGroupCoords(panels: { g: BufferGeometry; face: 1 | -1 }[]): BufferGeometry[] {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const { g } of panels) {
    const pos = g.getAttribute("position");
    for (let i = 0; i < pos.count; i++) {
      minX = Math.min(minX, pos.getX(i));
      maxX = Math.max(maxX, pos.getX(i));
      minY = Math.min(minY, pos.getY(i));
      maxY = Math.max(maxY, pos.getY(i));
    }
  }
  return panels.map(({ g, face }) => {
    const pos = g.getAttribute("position");
    const coords = new Float32Array(pos.count * 3);
    const info = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      coords.set([face > 0 ? pos.getX(i) - minX : maxX - pos.getX(i), pos.getY(i) - minY, maxX - minX], i * 3);
      info.set([maxY - minY, 0], i * 2);
    }
    g.setAttribute("aScreen", new BufferAttribute(coords, 3));
    g.setAttribute("aScreenInfo", new BufferAttribute(info, 2));
    return g;
  });
}
