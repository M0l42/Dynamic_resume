import { isTouchDevice } from "../core/input";
import { useGame } from "../core/store";
import { STONE_COLORS, THRESHOLDS } from "../games/gauntlet/logic";
import { STRINGS } from "./strings";

/**
 * The gauntlet's HUD while you wear it (a secret): its five stones (a ring on the ones a
 * blink locked), the attention meter with the thresholds marked, and what to press. Every
 * snap flashes the screen white.
 */
export function GauntletHud() {
  const g = useGame((s) => s.gauntlet);
  const snaps = useGame((s) => s.snaps);
  const t = STRINGS[useGame((s) => s.lang)];
  return (
    <>
      {snaps > 0 && <div key={snaps} className="snap-flash" aria-hidden="true" />}
      {g && (
        <div className="gauntlet-hud" aria-live="off">
          <div className="gauntlet-stones" aria-label={`${t.gauntlet} ${g.stones}/${STONE_COLORS.length}`}>
            <span className="fight-label">{t.gauntlet}</span>
            {STONE_COLORS.map((color, i) => (
              <span
                key={i}
                className={`gauntlet-stone${i < g.stones ? " on" : ""}${i < g.locked ? " locked" : ""}${g.charged ? " charged" : ""}`}
                style={{ "--stone": color } as React.CSSProperties}
              />
            ))}
          </div>
          <div className="gauntlet-meter" aria-label={`${t.attention} ${g.attention}`}>
            <span style={{ width: `${g.attention}%` }} />
            {THRESHOLDS.map((v) => (
              <i key={v} style={{ left: `${v}%` }} />
            ))}
          </div>
          <p className="fight-hint">
            {g.recharge > 0
              ? t.recharging.replace("{n}", String(g.recharge))
              : g.charged
                ? t.gauntletCharged
                : isTouchDevice()
                  ? `${t.focus} · ${t.blink}`
                  : t.gauntletHint}
          </p>
        </div>
      )}
    </>
  );
}
