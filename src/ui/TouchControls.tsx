import { Joystick, VirtualButton } from "ecctrl/input";
import { isTouchDevice, TOUCH } from "../core/input";
import { useGame } from "../core/store";
import { STRINGS } from "./strings";

/**
 * Touch layout per mode (D13): stick bottom-left, actions bottom-right.
 * Climbing needs no overlay: holds are tapped directly in the world.
 */
export function TouchControls() {
  const { mode, nearby, lang, fight, gauntlet, smash } = useGame();
  if (!isTouchDevice()) return null;
  const t = STRINGS[lang];

  if (mode.kind === "walk") {
    return (
      <div className="touch">
        <div className="touch-left"><Joystick id={TOUCH.move} /></div>
        <div className="touch-right">
          {fight && !fight.result && <VirtualButton id={TOUCH.fire} label={t.shoot} />}
          {smash?.phase === "fight" && <VirtualButton id={TOUCH.block} label={t.block} />}
          {smash?.phase === "fight" && <VirtualButton id={TOUCH.dodge} label={t.dodge} />}
          {smash?.phase === "fight" && <VirtualButton id={TOUCH.fire} label={t.smashHelpTouch.split(" · ")[0]!} />}
          {gauntlet && <VirtualButton id={TOUCH.focus} label={t.focus} />}
          {gauntlet && <VirtualButton id={TOUCH.blink} label={gauntlet.charged ? t.snap : t.blink} />}
          {nearby && (
            <VirtualButton id={TOUCH.action} label={nearby === "car" ? t.drive : nearby.startsWith("pitch:") ? t.climb : t.read} />
          )}
        </div>
      </div>
    );
  }
  if (mode.kind === "drive") {
    return (
      <div className="touch">
        <div className="touch-left"><Joystick id={TOUCH.steer} /></div>
        <div className="touch-right">
          <VirtualButton id={TOUCH.brake} label={t.brake} />
          <VirtualButton id={TOUCH.gas} label={t.gas} />
        </div>
      </div>
    );
  }
  return null;
}
