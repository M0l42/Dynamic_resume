import { useButtonStore, useJoystickStore } from "ecctrl/input";

/**
 * The one place raw input is read (eng review 1A). Held keys are polled by the
 * active controller; one-shot presses are queued and consumed once per frame by
 * the InputRouter, so a single Escape can never both exit a car and close a panel.
 */

const held = new Set<string>();
const pressed: string[] = [];

function isTyping(target: EventTarget | null) {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}

export function installKeyboard(): () => void {
  const down = (e: KeyboardEvent) => {
    if (isTyping(e.target)) return;
    if (!e.repeat) pressed.push(e.code);
    held.add(e.code);
    if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
  };
  const up = (e: KeyboardEvent) => held.delete(e.code);
  const clear = () => held.clear();
  // A held left click on the world counts as a key ("Mouse0"): the barrier fight fires with it.
  const press = (e: PointerEvent) => e.button === 0 && e.pointerType === "mouse" && e.target instanceof HTMLCanvasElement && held.add("Mouse0");
  const release = (e: PointerEvent) => e.button === 0 && held.delete("Mouse0");
  window.addEventListener("keydown", down);
  window.addEventListener("keyup", up);
  window.addEventListener("blur", clear);
  window.addEventListener("pointerdown", press);
  window.addEventListener("pointerup", release);
  return () => {
    window.removeEventListener("keydown", down);
    window.removeEventListener("keyup", up);
    window.removeEventListener("blur", clear);
    window.removeEventListener("pointerdown", press);
    window.removeEventListener("pointerup", release);
  };
}

export const isDown = (...codes: string[]) => codes.some((c) => held.has(c));

/** Drains the one-shot key presses since the last call. */
export function takePressed(): string[] {
  return pressed.splice(0);
}

export const KEYS = {
  forward: ["KeyW", "ArrowUp"],
  backward: ["KeyS", "ArrowDown"],
  left: ["KeyA", "ArrowLeft"],
  right: ["KeyD", "ArrowRight"],
  run: ["ShiftLeft", "ShiftRight"],
  jump: ["Space"],
  action: ["KeyE", "Enter"],
  back: ["Escape", "Backspace"],
  reset: ["KeyR"],
  fire: ["KeyF", "Mouse0"],
} as const;

export const TOUCH = { move: "move", steer: "steer", action: "action", back: "back", gas: "gas", brake: "brake", fire: "fire" } as const;

export function joystick(id: string): { x: number; y: number } {
  const j = useJoystickStore.getState().joysticks[id];
  return j?.active ? { x: j.x, y: j.y } : { x: 0, y: 0 };
}

export const buttonDown = (id: string) => Boolean(useButtonStore.getState().buttons[id]);

/** Coarse pointer = touch-first device: show touch controls and touch wording (D8, D13). */
export const isTouchDevice = () => typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;

export const prefersReducedMotion = () =>
  typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
