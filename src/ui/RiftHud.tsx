import { useEffect } from "react";
import { useGame } from "../core/store";
import { HP } from "../games/rift/logic";
import { STRINGS } from "./strings";
import { useCountdownBeep } from "./useCountdownBeep";

const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;

/** Dodge the skillshots' HUD: the 3-2-1, then time lasted, HP, Chronobreak; your time after. */
export function RiftHud() {
  const h = useGame((s) => s.rift);
  const t = STRINGS[useGame((s) => s.lang)];
  const over = h?.phase === "over";
  useEffect(() => {
    if (!over) return;
    const id = setTimeout(() => useGame.getState().setRift(null), 6000);
    return () => clearTimeout(id);
  }, [over]);
  useCountdownBeep(h?.phase === "countdown" ? Math.max(1, Math.ceil(3 - h.t)) : 0);
  if (!h) return null;
  if (h.phase === "countdown") return <div className="fight-banner smash-banner" role="status">{Math.max(1, Math.ceil(3 - h.t))}</div>;
  return (
    <div className="fight-hud" aria-live="off">
      <div className="fight-row"><span className="fight-label">{t.rift}</span><span className="fight-count">{fmt(h.t)}</span></div>
      <div className="fight-row">
        <span className="fight-label">{t.hp}</span>
        <span className="fight-hp">{Array.from({ length: HP }, (_, i) => <span key={i} className={i < h.hp ? "on" : ""} />)}</span>
      </div>
      <div className="fight-row"><span className="fight-label">{t.chronobreak}</span><span className="fight-count">{h.rewindIn > 0 ? `${h.rewindIn}s` : t.ready}</span></div>
      {h.best !== null && <div className="fight-row"><span className="fight-label">{t.yourBest}</span><span className="fight-count">{fmt(h.best)}</span></div>}
      {over && <p className="fight-hint">{t.lasted.replace("{time}", fmt(h.t))}{h.improved ? ` · ${t.newBest}` : ""}</p>}
    </div>
  );
}
