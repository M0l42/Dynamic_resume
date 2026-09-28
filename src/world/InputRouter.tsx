import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { bodies } from "../core/bodies";
import { KEYS, TOUCH, buttonDown, installKeyboard, takePressed } from "../core/input";
import { useGame } from "../core/store";
import { resetCar } from "../controllers/Car";
import { NEAR_CAR, NEAR_WALL, WALL } from "./layout";

const DIRECTIONS: Record<string, { x: number; y: number }> = {
  ArrowUp: { x: 0, y: 1 },
  KeyW: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0.4 },
  KeyA: { x: -1, y: 0.4 },
  ArrowRight: { x: 1, y: 0.4 },
  KeyD: { x: 1, y: 0.4 },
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
        let nearby: "car" | "wall" | null = null;
        if (p && car && p.distanceTo(car) < NEAR_CAR) nearby = "car";
        else if (p && Math.hypot(p.x - WALL.base[0], p.z - WALL.base[2]) < NEAR_WALL && p.y < 3) nearby = "wall";
        game.setNearby(nearby);
        if (actionPressed && nearby === "car") game.dispatch({ type: "ENTER_CAR" });
        else if (actionPressed && nearby === "wall") game.dispatch({ type: "START_CLIMB" });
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
