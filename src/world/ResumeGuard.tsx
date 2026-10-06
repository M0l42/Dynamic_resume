import { useEffect } from "react";
import { useThree } from "@react-three/fiber";

/**
 * Coming back to the tab (or a window that was fully covered) after a while, the browser
 * resumes animation frames with the whole time away as one frame delta. Anything that scales
 * a force by it (the car's anti-roll) would fire a huge impulse and send the body flying. The
 * moment the page is visible again, read the clock once so the first real frame sees a normal delta.
 */
export function ResumeGuard() {
  const clock = useThree((s) => s.clock);
  useEffect(() => {
    const swallowGap = () => {
      if (!document.hidden) clock.getDelta();
    };
    document.addEventListener("visibilitychange", swallowGap);
    window.addEventListener("focus", swallowGap);
    return () => {
      document.removeEventListener("visibilitychange", swallowGap);
      window.removeEventListener("focus", swallowGap);
    };
  }, [clock]);
  return null;
}
