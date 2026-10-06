import { useEffect } from "react";
import { useGame } from "../core/store";
import { SONIC_LAP } from "../games/marathon/logic";
import { STRINGS } from "./strings";
import { useCountdownBeep } from "./useCountdownBeep";

const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;

/** The marathon's HUD: the 3-2-1, then the clock, checkpoints passed and Sonic's time; the result after. */
export function MarathonHud() {
  const h = useGame((s) => s.marathon);
  const t = STRINGS[useGame((s) => s.lang)];
  const over = h?.phase === "done" || h?.phase === "dq";
  useEffect(() => {
    if (!over) return;
    const id = setTimeout(() => useGame.getState().setMarathon(null), 6000);
    return () => clearTimeout(id);
  }, [over]);
  useCountdownBeep(h?.phase === "countdown" ? Math.max(1, Math.ceil(3 - h.t)) : 0);
  if (!h) return null;
  if (h.phase === "countdown") return <div className="fight-banner smash-banner" role="status">{Math.max(1, Math.ceil(3 - h.t))}</div>;
  if (h.phase === "dq") return <div className="fight-banner" role="status">{t.noCars}</div>;
  const result = h.phase === "done" && h.time !== null ? (h.time < SONIC_LAP ? t.beatSonic : t.sonicWon) : null;
  return (
    <div className="fight-hud" aria-live="off">
      <div className="fight-row"><span className="fight-label">{t.marathon}</span><span className="fight-count">{fmt(h.time ?? h.t)}</span></div>
      <div className="fight-row"><span className="fight-label">{t.checkpoints}</span><span className="fight-count">{h.next}/{h.total}</span></div>
      <div className="fight-row"><span className="fight-label">{t.sonicTime}</span><span className="fight-count">{fmt(SONIC_LAP)}</span></div>
      {h.best !== null && <div className="fight-row"><span className="fight-label">{t.yourBest}</span><span className="fight-count">{fmt(h.best)}</span></div>}
      {h.phase === "running" && h.t < 6 && <p className="fight-hint">{t.sprintHint}</p>}
      {result && <p className="fight-hint">{result}{h.improved ? ` · ${t.newBest}` : ""}</p>}
    </div>
  );
}
