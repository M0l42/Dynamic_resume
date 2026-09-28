import { bodies } from "./bodies";
import type { ModeEvent } from "./modeMachine";
import { useGame } from "./store";

/**
 * ?test=1 exposes a tiny API so Playwright can assert on game state instead of pixels,
 * and teleport instead of walking (eng review 13A). Never enabled otherwise.
 */
export function installTestHook() {
  if (!new URLSearchParams(location.search).has("test")) return;
  Object.assign(window, {
    __game: {
      mode: () => useGame.getState().mode,
      nearby: () => useGame.getState().nearby,
      focus: () => bodies.focus.toArray(),
      carPosition: () => bodies.car?.currPos.toArray() ?? null,
      dispatch: (event: ModeEvent) => useGame.getState().dispatch(event),
      teleport(x: number, y: number, z: number) {
        bodies.walker?.body.setTranslation({ x, y, z }, true);
        bodies.walker?.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      },
      climb: (dx: number, dy: number) => bodies.climb?.move({ x: dx, y: dy }),
      drawCalls: () => bodies.drawCalls,
      walkYaw: () => bodies.walkYaw,
      shadowCenter: () => bodies.shadowCenter.toArray(),
      carUp: () => bodies.car?.bodyYAxis.y ?? null,
      bodies,
    },
  });
}
