import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { SRGBColorSpace, VideoTexture } from "three";
import { bodies } from "../core/bodies";
import { useGame } from "../core/store";
import { screenMaterial, setScreenVideo } from "./screenMaterial";
import type { Toy } from "./worldPlan";

const TYPES: Record<string, string> = { webm: 'video/webm; codecs="vp9"', mp4: 'video/mp4; codecs="avc1.4D401E"' };

/** The first source this browser can play (the list is best format first). */
function pickSource(video: HTMLVideoElement, sources: string[]): string {
  const playable = sources.find((src) => video.canPlayType(TYPES[src.split(".").pop()!] ?? "") !== "") ?? sources[sources.length - 1]!;
  return import.meta.env.BASE_URL + playable;
}

/**
 * A footage button (M3, the Sonic agent): E plays the project's video on every screen in
 * the world at once (totems, facades, video walls, the ring, the billboard), the way
 * Cenareo's synced players acted as one. E again gives the screens back to the slides.
 * Nothing downloads until the first press; the clip loops, muted, and resumes where it stopped.
 */
export function ScreenFootage({ toy }: { toy: Toy }) {
  const on = useGame((s) => Boolean(s.toys[toy.id]));
  const player = useRef<{ video: HTMLVideoElement; texture: VideoTexture } | null>(null);

  useEffect(() => {
    if (!on || !toy.video) return;
    if (!player.current) {
      const video = document.createElement("video");
      video.muted = true;
      video.setAttribute("muted", ""); // Safari wants the attribute for muted autoplay
      video.loop = true;
      video.playsInline = true;
      video.preload = "auto";
      video.src = pickSource(video, toy.video);
      const texture = new VideoTexture(video);
      texture.colorSpace = SRGBColorSpace;
      player.current = { video, texture };
    }
    const { video, texture } = player.current;
    let active = true;
    // Swap only once frames flow, so the screens never go black while it buffers.
    const show = () => active && setScreenVideo(texture, video.videoWidth / video.videoHeight || 16 / 9);
    video.addEventListener("playing", show, { once: true });
    video.play().catch(() => {}); // a failed play leaves the slides up
    return () => {
      active = false;
      video.removeEventListener("playing", show);
      video.pause();
      if (screenMaterial.uniforms.uVideo!.value === texture) setScreenVideo(null);
    };
  }, [on, toy.video]);

  useEffect(
    () => () => {
      player.current?.texture.dispose();
      player.current?.video.removeAttribute("src");
      player.current = null;
      delete bodies.toyStates[toy.id];
    },
    [toy.id],
  );

  useFrame(() => {
    const p = player.current;
    const showing = p !== null && screenMaterial.uniforms.uVideo!.value === p.texture;
    bodies.toyStates[toy.id] = { onScreens: showing ? 1 : 0, time: p?.video.currentTime ?? 0 };
  });
  return null;
}
