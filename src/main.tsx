import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { installTestHook } from "./core/testHook";
import { useGame } from "./core/store";
import "./ui/tokens.css";

installTestHook();
document.documentElement.lang = useGame.getState().lang;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
