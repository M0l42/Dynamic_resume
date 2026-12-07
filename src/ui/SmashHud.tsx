import { isTouchDevice, keyLabel } from "../core/input";
import { useGame } from "../core/store";
import { STRINGS } from "./strings";
import { useCountdownBeep } from "./useCountdownBeep";

/**
 * The Smash fight's HUD, the way Smash shows it: a card for each fighter with the damage %
 * (it reddens as it climbs) and the stocks left; a 3-2-1-GO! before, "GAME!" after.
 */
export function SmashHud() {
  const h = useGame((s) => s.smash);
  const lang = useGame((s) => s.lang);
  const t = STRINGS[lang];
  useCountdownBeep(h?.phase === "intro" ? h.countdown : 0);
  if (!h || h.phase === "gave-up") return null;
  const card = (name: string, pct: number, stocks: number, color: string) => (
    <div className="smash-card" style={{ "--fighter": color } as React.CSSProperties}>
      <span className="smash-name">{name}</span>
      <span className="smash-pct" style={{ color: `hsl(${Math.max(0, 50 - pct / 3)} 95% ${Math.max(45, 90 - pct / 4)}%)` }}>
        {pct}
        <small>%</small>
      </span>
      <span className="smash-stocks" aria-label={`${stocks} stocks`}>
        {Array.from({ length: stocks }, (_, i) => (
          <i key={i} />
        ))}
      </span>
    </div>
  );
  return (
    <>
      <div className="smash-hud" aria-live="off">
        {card(t.you, h.you.pct, h.you.stocks, "#C8743A")}
        {card("Inkling", h.foe.pct, h.foe.stocks, "#8E3FD8")}
        {h.phase === "fight" && <p className="fight-hint">{isTouchDevice() ? t.smashHelpTouch : t.smashHelp.replace("{dodge}", keyLabel("KeyQ", lang))}</p>}
      </div>
      {h.phase === "intro" && (
        <div className="fight-banner smash-banner" role="status">
          {h.countdown > 0 ? h.countdown : t.go}
        </div>
      )}
      {(h.phase === "won" || h.phase === "lost") && (
        <div className={`fight-banner smash-banner ${h.phase === "won" ? "fight-won" : ""}`} role="status">
          {t.game} {h.phase === "won" ? t.smashWon : t.smashLost}
        </div>
      )}
    </>
  );
}
