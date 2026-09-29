import { useFrame } from "@react-three/fiber";
import { bodies } from "../core/bodies";

/** Records last frame's draw calls so E2E can enforce the ~150 budget (12A). */
export function DrawCallProbe() {
  useFrame(({ gl, scene }) => {
    bodies.scene = scene;
    bodies.drawCalls = gl.info.render.calls;
  });
  return null;
}
