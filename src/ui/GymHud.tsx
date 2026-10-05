import { useEffect } from "react";
import { useGame } from "../core/store";
import { STRINGS } from "./strings";

/** The gym's HUD: the bar's meter (green zone, swinging cursor), kg on the bar, reps and fails. */
export function GymHud() {
  const h = useGame((s) => s.gym);
  const t = STRINGS[useGame((s) => s.lang)];
  const done = h?.phase === "done";
  useEffect(() => {
    if (!done) return;
    const id = setTimeout(() => useGame.getState().setGym(null), 5000);
    return () => clearTimeout(id);
  }, [done]);
  if (!h) return null;
  return (
    <div className="fight-hud" aria-live="off">
      <div className="fight-row"><span className="fight-label">{t.bench}</span><span className="fight-count">{h.kg} kg</span></div>
      <div className="gym-meter" aria-hidden>
        <span className="gym-zone" style={{ left: `${(0.5 - h.zone) * 100}%`, width: `${h.zone * 200}%` }} />
        <span className="gym-cursor" style={{ left: `${h.cursor * 100}%` }} />
      </div>
      <div className="fight-row"><span className="fight-label">{t.reps}</span><span className="fight-count">{h.reps}{h.fails > 0 && ` · ${"✕".repeat(h.fails)}`}</span></div>
      {h.best !== null && <div className="fight-row"><span className="fight-label">{t.yourBest}</span><span className="fight-count">{h.best} kg</span></div>}
      <p className="fight-hint">{done ? `${t.setDone.replace("{kg}", String(Math.max(0, h.kg - 5)))}${h.improved ? ` · ${t.newBest}` : ""}` : t.gymHelp}</p>
    </div>
  );
}
