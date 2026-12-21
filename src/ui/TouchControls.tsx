import { Joystick, VirtualButton } from "ecctrl/input";
import { isTouchDevice, TOUCH } from "../core/input";
import { useGame } from "../core/store";
import { useArsenal } from "../core/arsenal";
import { STRINGS } from "./strings";

/**
 * Touch layout per mode (D13): stick bottom-left, actions bottom-right.
 * Climbing needs no overlay: holds are tapped directly in the world.
 */
export function TouchControls() {
  const { mode, nearby, lang, fight, gauntlet, smash, rift, carrying } = useGame();
  const equipped = useArsenal((s) => s.equipped);
  if (!isTouchDevice()) return null;
  const t = STRINGS[lang];

  const smashOn = smash?.phase === "intro" || smash?.phase === "fight";
  const riftOn = rift?.phase === "countdown" || rift?.phase === "running" || rift?.phase === "duel";
  const duelOn = rift?.phase === "duel";
  const free = !smashOn && !riftOn && !(fight && !fight.result) && carrying === null && !nearby;
  if (mode.kind === "walk") {
    return (
      <div className="touch">
        <div className="touch-left"><Joystick id={TOUCH.move} /></div>
        <div className="touch-right">
          {fight && !fight.result && <VirtualButton id={TOUCH.fire} label={t.shoot} />}
          {(smash?.phase === "fight" || duelOn) && <VirtualButton id={TOUCH.block} label={t.block} />}
          {(smash?.phase === "fight" || duelOn) && <VirtualButton id={TOUCH.dodge} label={t.dodge} />}
          {duelOn && <VirtualButton id={TOUCH.fire} label={t.attack} />}
          {smash?.phase === "fight" && <VirtualButton id={TOUCH.fire} label={t.smashHelpTouch.split(" · ")[0]!} />}
          {/* Your weapon anywhere else (games/armed): attack or shoot, roll; block with a melee weapon. */}
          {free && <VirtualButton id={TOUCH.dodge} label={t.dodge} />}
          {free && equipped !== "pistols" && <VirtualButton id={TOUCH.block} label={t.block} />}
          {free && <VirtualButton id={TOUCH.fire} label={equipped === "pistols" ? t.shoot : t.attack} />}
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
