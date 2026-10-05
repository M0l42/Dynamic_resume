import { useEffect } from "react";
import { useGame } from "../core/store";
import { STRINGS } from "./strings";

const fmt = (s: number) => `${s.toFixed(1)}s`;

/** The parkour course's HUD: the clock, then your time (or "fell"), and your best. */
export function ParkourHud() {
  const h = useGame((s) => s.parkour);
  const t = STRINGS[useGame((s) => s.lang)];
  const over = h?.phase === "done" || h?.phase === "fell";
  useEffect(() => {
    if (!over) return;
    const id = setTimeout(() => useGame.getState().setParkour(null), 5000);
    return () => clearTimeout(id);
  }, [over]);
  if (!h) return null;
  return (
    <div className="fight-hud" aria-live="off">
      <div className="fight-row"><span className="fight-label">{t.parkour}</span><span className="fight-count">{fmt(h.time ?? h.t)}</span></div>
      {h.best !== null && <div className="fight-row"><span className="fight-label">{t.yourBest}</span><span className="fight-count">{fmt(h.best)}</span></div>}
      {h.phase === "fell" && <p className="fight-hint">{t.parkourFell}</p>}
      {h.phase === "done" && <p className="fight-hint">{t.parkourDone.replace("{time}", fmt(h.time ?? 0))}{h.improved ? ` · ${t.newBest}` : ""}</p>}
    </div>
  );
}
