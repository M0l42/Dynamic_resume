import { useEffect } from "react";
import { useThree } from "@react-three/fiber";

/**
 * Test-only (?test=1&fps=N): renders at most N frames per second, to reproduce slow
 * phones on a fast machine. Physics keeps its fixed 60 Hz step and catches up, exactly
 * as it does on a real slow device.
 */
export function readFpsCap(): number | null {
  const params = new URLSearchParams(location.search);
  const fps = Number(params.get("fps"));
  return params.has("test") && fps > 0 ? fps : null;
}

export function FpsCap({ fps }: { fps: number }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const id = setInterval(() => invalidate(), 1000 / fps);
    return () => clearInterval(id);
  }, [fps, invalidate]);
  return null;
}
