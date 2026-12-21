import { Suspense, useEffect } from "react";
import { Canvas } from "@react-three/fiber";
import { Physics } from "@react-three/rapier";
import { PerformanceMonitor, useProgress } from "@react-three/drei";
import { useGame } from "./core/store";
import { movementOf, pitchOf } from "./core/modeMachine";
import { pitchById } from "./world/pitches";
import { url } from "./core/url";
import { resumePath } from "./content/renderResume";
import { Walker } from "./controllers/Walker";
import { Car } from "./controllers/Car";
import { Climber } from "./controllers/Climber";
import { Environment } from "./world/Environment";
import { Blockout } from "./world/Blockout";
import { CoreColliders } from "./world/CoreColliders";
import { FollowCamera } from "./world/FollowCamera";
import { Armed } from "./games/armed/view";
import { InputRouter } from "./world/InputRouter";
import { DrawCallProbe } from "./world/DrawCallProbe";
import { FpsCap, readFpsCap } from "./world/FpsCap";
import { ResumeGuard } from "./world/ResumeGuard";
import { ContextLossGuard } from "./world/ContextLossGuard";
import { ContextLostCard } from "./ui/ContextLostCard";
import { UpdateToast } from "./ui/UpdateToast";
import { ExhibitHost } from "./exhibits/ExhibitHost";

const fpsCap = readFpsCap();
import { Hud } from "./ui/Hud";
import { Prompts } from "./ui/Prompts";
import { FightHud } from "./ui/FightHud";
import { GauntletHud } from "./ui/GauntletHud";
import { SmashHud } from "./ui/SmashHud";
import { ArsenalBar } from "./ui/ArsenalBar";
import { MarathonHud } from "./ui/MarathonHud";
import { RiftHud } from "./ui/RiftHud";
import { GymHud } from "./ui/GymHud";
import { ParkourHud } from "./ui/ParkourHud";
import { TouchControls } from "./ui/TouchControls";
import { STRINGS } from "./ui/strings";
import { useQuality } from "./core/quality";

/** Mounts exactly one player body for the current mode (D19). */
function Player() {
  const mode = useGame((s) => s.mode);
  const movement = movementOf(mode);
  const pitch = pitchById.get(pitchOf(mode) ?? "");
  const inExhibit = mode.kind === "exhibit";
  return (
    <>
      <Car driving={movement === "drive" && !inExhibit} />
      {movement === "walk" && <Walker active={!inExhibit} />}
      {movement === "climb" && pitch && <Climber key={pitch.id} pitch={pitch} />}
    </>
  );
}

/** Hands the boot shell over to the world once assets are in (11A). */
function ShellHandoff() {
  const { active, progress } = useProgress();
  useEffect(() => {
    const bar = document.getElementById("shell-bar");
    if (bar) bar.style.transform = `scaleX(${progress / 100})`;
    if (!active) document.getElementById("shell")?.classList.add("ready");
  }, [active, progress]);
  return null;
}

export function App() {
  const lang = useGame((s) => s.lang);
  const contextLost = useGame((s) => s.contextLost);
  const { dpr, shadows, onDecline, onIncline } = useQuality();
  const t = STRINGS[lang];
  return (
    <>
      <a className="skip-link" href={url(resumePath(lang))}>{t.skip}</a>
      <Hud />
      <Canvas
        shadows={shadows}
        dpr={dpr}
        camera={{ position: [0, 7, 10], fov: 50, near: 0.1, far: 1000 }}
        frameloop={fpsCap ? "demand" : "always"}
        aria-label={t.canvasLabel}
        role="img"
      >
        {fpsCap && <FpsCap fps={fpsCap} />}
        <ContextLossGuard />
        <ResumeGuard />
        <PerformanceMonitor onDecline={onDecline} onIncline={onIncline} />
        <Suspense fallback={null}>
          <Environment />
          <Physics paused={contextLost}>
            <CoreColliders />
            <Blockout />
            <Player />
          </Physics>
          <FollowCamera />
          <Armed />
          <InputRouter />
          <ShellHandoff />
          <DrawCallProbe />
        </Suspense>
      </Canvas>
      <Prompts />
      <FightHud />
      <GauntletHud />
      <SmashHud />
      <ArsenalBar />
      <MarathonHud />
      <RiftHud />
      <GymHud />
      <ParkourHud />
      <TouchControls />
      <ExhibitHost />
      <ContextLostCard />
      <UpdateToast />
    </>
  );
}
