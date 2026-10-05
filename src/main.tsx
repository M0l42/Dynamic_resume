import { installSfx } from "./core/sfx";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { installTestHook } from "./core/testHook";
import { useGame } from "./core/store";
import { bodies } from "./core/bodies";
import { takeResumePoint } from "./core/resumePoint";
// Self-hosted fonts (DT6): no third-party font requests.
import "@fontsource/bricolage-grotesque/600.css";
import "@fontsource/bricolage-grotesque/700.css";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/jetbrains-mono/500.css";
import "./ui/tokens.css";

installTestHook();
installSfx();
// Read (and clear) the reload resume point once, before React renders anything.
bodies.pendingResume = takeResumePoint();
document.documentElement.lang = useGame.getState().lang;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
