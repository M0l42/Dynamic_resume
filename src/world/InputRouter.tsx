import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { bodies } from "../core/bodies";
import { KEYS, TOUCH, buttonDown, installKeyboard, takePressed } from "../core/input";
import { nearbyExhibitId, nearbyPitchId, nearbyToyId, useGame, type Nearby } from "../core/store";
import { resetCar } from "../controllers/Car";
import { NEAR_BARRIER, NEAR_CAR, NEAR_PITCH, NEAR_TOY } from "./layout";
import { PITCHES } from "./pitches";
import { CLIMB_DIRECTIONS } from "../games/climb/logic";
import { ORDER_PREFIX } from "../games/restaurant/logic";
import { play } from "../core/sfx";
import { PLAN } from "./plan";

/** Keys → climbing directions (the route needs sideways moves; Down backs off a mistake). */
const DIRECTIONS: Record<string, { x: number; y: number }> = {
  ArrowUp: CLIMB_DIRECTIONS.up,
  KeyW: CLIMB_DIRECTIONS.up,
  ArrowDown: CLIMB_DIRECTIONS.down,
  KeyS: CLIMB_DIRECTIONS.down,
  ArrowLeft: CLIMB_DIRECTIONS.left,
  KeyA: CLIMB_DIRECTIONS.left,
  ArrowRight: CLIMB_DIRECTIONS.right,
  KeyD: CLIMB_DIRECTIONS.right,
};

/**
 * The single consumer of one-shot input (1A). Turns key presses and touch taps into
 * mode events, based on the current mode and what the player is standing next to.
 */
export function InputRouter() {
  const prevButtons = useRef({ action: false, back: false });
  useEffect(() => installKeyboard(), []);

  useFrame(() => {
    const game = useGame.getState();
    const presses = takePressed();
    const action = buttonDown(TOUCH.action);
    const back = buttonDown(TOUCH.back);
    const tappedAction = action && !prevButtons.current.action;
    const tappedBack = back && !prevButtons.current.back;
    prevButtons.current = { action, back };

    const pressed = (codes: readonly string[]) => presses.some((p) => codes.includes(p));
    const actionPressed = pressed(KEYS.action) || tappedAction;
    const backPressed = pressed(KEYS.back) || tappedBack;

    switch (game.mode.kind) {
      case "walk": {
        // Proximity drives the context prompt ("[E] Drive") and what the action key does.
        const p = bodies.walker?.currPos;
        const car = bodies.car?.currPos;
        let nearby: Nearby = null;
        const pitch =
          p &&
          PITCHES.find((pt) => Math.abs(p.y - pt.base[1]) < 1.8 && Math.hypot(p.x - pt.base[0], p.z - pt.base[2]) < NEAR_PITCH);
        // A toy's button wins when you stand right at it (it's small; the sign is nearby).
        // The barrier and the Smash pad are only "buttons" between fights.
        const toy =
          p &&
          PLAN.toys.find(
            (tb) =>
              Math.abs(p.y - tb.button[1] - 1) < 2.5 && // at its level (the target pad is up on the shelf)
              Math.hypot(p.x - tb.button[0], p.z - tb.button[2]) < (tb.display === "barrier" ? NEAR_BARRIER : NEAR_TOY) &&
              !((tb.display === "barrier" || tb.display === "smash") && game.toys[tb.id]) &&
              // The burger joint's tables and bin are only buttons when they have something to do.
              !(tb.display === "seat" && !game.carrying && !game.trays[tb.id]) &&
              !(tb.display === "bin" && !game.carrying),
          );
        if (p && car && p.distanceTo(car) < NEAR_CAR) nearby = "car";
        else if (toy) nearby = `toy:${toy.id}`;
        else if (pitch) nearby = `pitch:${pitch.id}`;
        else if (p) {
          // Closest exhibit sign within its radius (the plan guarantees signs don't overlap).
          let best = Infinity;
          for (const e of PLAN.exhibits) {
            const d = Math.hypot(p.x - e.position[0], p.z - e.position[2]);
            if (d < e.radius && d < best && Math.abs(p.y - e.position[1] - 1) < 3) {
              best = d;
              nearby = `exhibit:${e.id}`;
            }
          }
        }
        game.setNearby(nearby);
        const exhibitId = nearbyExhibitId(nearby);
        const pitchId = nearbyPitchId(nearby);
        const toyId = nearbyToyId(nearby);
        const toyKind = PLAN.toys.find((tb) => tb.id === toyId)?.display;
        if (actionPressed && nearby === "car") game.dispatch({ type: "ENTER_CAR" });
        else if (actionPressed && toyId && toyKind === "order") {
          // A tray waiting at the till is picked up first; then the till takes orders again.
          if (game.trays[toyId] && !game.carrying) {
            game.pickUpTray(toyId);
            play("click");
          } else game.dispatch({ type: "OPEN_EXHIBIT", id: ORDER_PREFIX + toyId });
        } else if (actionPressed && toyId && toyKind === "seat") {
          if (game.carrying) game.setDownTray(toyId);
          else game.finishTray(toyId);
          play("checkpoint");
        } else if (actionPressed && toyKind === "bin") {
          game.binTray();
          play("click");
        } else if (actionPressed && toyId) game.toggleToy(toyId);
        // With the snake out and nothing else at hand, E drops an apple at your feet.
        else if (actionPressed && !nearby && p && bodies.snake) bodies.snake.drop(p.x, p.z);
        else if (actionPressed && pitchId) game.dispatch({ type: "START_CLIMB", pitch: pitchId });
        else if (actionPressed && exhibitId) game.dispatch({ type: "OPEN_EXHIBIT", id: exhibitId });
        break;
      }
      case "drive":
        if (backPressed || actionPressed) game.dispatch({ type: "EXIT_CAR" });
        else if (pressed(KEYS.reset)) resetCar();
        break;
      case "climb":
        if (backPressed) game.dispatch({ type: "BACK" });
        else for (const code of presses) {
          const dir = DIRECTIONS[code];
          if (dir) bodies.climb?.move(dir);
        }
        break;
      case "exhibit":
        if (backPressed) game.dispatch({ type: "BACK" });
        break;
    }
  });
  return null;
}
