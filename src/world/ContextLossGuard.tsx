import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import { useGame } from "../core/store";

/**
 * WebGL context loss (eng review 6A): phones drop the GPU context when a tab is
 * backgrounded or memory runs low. Without handling, the canvas stays black. We keep the
 * context restorable, pause physics, and show a "Tap to resume" card until it's back.
 */
export function ContextLossGuard() {
  const canvas = useThree((s) => s.gl.domElement);
  useEffect(() => {
    const setLost = useGame.getState().setContextLost;
    const onLost = (e: Event) => {
      e.preventDefault(); // tells the browser we'll handle restoration
      setLost(true);
    };
    const onRestored = () => setLost(false);
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);
    return () => {
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
    };
  }, [canvas]);
  return null;
}
