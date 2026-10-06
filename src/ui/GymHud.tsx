import { useEffect } from "react";
import { useGame } from "../core/store";
import { STRINGS } from "./strings";

/** The gym's HUD: the meter (green zone, swinging cursor), kg on the bar (bench), reps and fails. */
export function GymHud() {
  const h = useGame((s) => s.gym);
  const t = STRINGS[useGame((s) => s.lang)];
  const done = h?.phase === "done";
  const bench = h?.station === "bench" || h?.station === "squat";
  useEffect(() => {
    if (!done) return;
    const id = setTimeout(() => useGame.getState().setGym(null), 5000);
    return () => clearTimeout(id);
  }, [done]);
  if (!h) return null;
  if (h.run) {
    return (
      <div className="fight-hud" aria-live="off">
        <div className="fight-row"><span className="fight-label">{t.treadmill}</span><span className="fight-count">{h.run.kmh} km/h</span></div>
        <div className="fight-row"><span className="fight-label">{t.distance}</span><span className="fight-count">{h.run.m} m</span></div>
        {!done && <div className="fight-row"><span className="fight-label">{t.timeLeft}</span><span className="fight-count">{h.run.left} s</span></div>}
        {h.best !== null && <div className="fight-row"><span className="fight-label">{t.yourBest}</span><span className="fight-count">{h.best} m</span></div>}
        <p className="fight-hint">{done ? `${t.runDone.replace("{m}", String(h.run.m))}${h.improved ? ` · ${t.newBest}` : ""}` : t.treadmillHelp}</p>
      </div>
    );
  }
  return (
    <div className="fight-hud" aria-live="off">
      <div className="fight-row"><span className="fight-label">{h.station === "squat" ? t.squat : bench ? t.bench : t.pullUps}</span>{bench && <span className="fight-count">{h.kg} kg</span>}</div>
      <div className="gym-meter" aria-hidden>
        <span className="gym-zone" style={{ left: `${(0.5 - h.zone) * 100}%`, width: `${h.zone * 200}%` }} />
        <span className="gym-cursor" style={{ left: `${h.cursor * 100}%` }} />
      </div>
      <div className="fight-row"><span className="fight-label">{t.reps}</span><span className="fight-count">{h.reps}{h.fails > 0 && ` · ${"✕".repeat(h.fails)}`}</span></div>
      {h.best !== null && <div className="fight-row"><span className="fight-label">{t.yourBest}</span><span className="fight-count">{bench ? `${h.best} kg` : h.best}</span></div>}
      <p className="fight-hint">{done ? `${bench ? t.setDone.replace("{kg}", String(Math.max(0, h.kg - 5))) : t.pullSetDone.replace("{n}", String(h.reps))}${h.improved ? ` · ${t.newBest}` : ""}` : t.gymHelp}</p>
    </div>
  );
}
