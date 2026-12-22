import { useEffect } from "react";
import { useArsenal } from "../core/arsenal";
import { useGame } from "../core/store";
import { HP } from "../games/rift/logic";
import { slotOf } from "../games/fight/arsenal";
import type { DuelHud } from "../core/store";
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
  if (h.phase === "duel" && h.duel) return <DuelHudView d={h.duel} t={t} />;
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
      {over && h.won === true && <p className="fight-hint">{t.duelWon.replace("{key}", String(slotOf("blade")))}</p>}
      {over && h.won === false && <p className="fight-hint">{t.duelLost}</p>}
      {over && h.won === false && <WeaponNudge t={t} />}
    </div>
  );
}

const bar = (label: string, hp: number, max: number, color: string, note?: string) => (
  <div className="fight-row">
    <span className="fight-label">{label}</span>
    <span className="fight-bar" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(hp)}>
      <span style={{ width: `${Math.max(0, (hp / max) * 100)}%`, background: color }} />
    </span>
    {note && <span className="fight-count">{note}</span>}
  </div>
);

/** The duel (games/duel): two HP bars, your R; the intro's banner with the fact about Nathan's main. */
function DuelHudView({ d, t }: { d: DuelHud; t: (typeof STRINGS)["en"] }) {
  return (
    <>
      <div className="fight-hud" aria-live="off">
        {bar(t.you, d.you, d.youMax, "#4cc46a", d.slowed ? t.slowed : undefined)}
        {bar(t.kairo, d.foe, d.foeMax, "#E0A030")}
        <div className="fight-row"><span className="fight-label">{t.chronobreak}</span><span className="fight-count">{d.rewindIn > 0 ? `${d.rewindIn}s` : t.ready}</span></div>
      </div>
      {d.phase === "intro" && (
        <div className="fight-banner smash-banner" role="status">
          {d.intro > 0 ? t.duelIn : t.go}
          <small className="smash-fact">{t.duelFact}</small>
        </div>
      )}
      {(d.phase === "won" || d.phase === "lost") && (
        <div className={`fight-banner smash-banner ${d.phase === "won" ? "fight-won" : ""}`} role="status">
          {d.phase === "won" ? t.duelWon.replace("{key}", String(slotOf("blade"))) : t.duelLost}
          {d.phase === "lost" && <small className="smash-fact"><WeaponNudge t={t} /></small>}
        </div>
      )}
    </>
  );
}

/**
 * Lost to Kairo with bare fists: he's meant to be hard that way. No lock, a nudge: go find a weapon
 * (the other fights leave one), or pick one you already have.
 */
function WeaponNudge({ t }: { t: (typeof STRINGS)["en"] }) {
  const { unlocked, equipped } = useArsenal();
  if (equipped !== "fists") return null;
  return <>{unlocked.length > 1 ? t.duelPickWeapon : t.duelBareHands}</>;
}
