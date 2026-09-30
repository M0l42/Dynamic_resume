import { useEffect, useState } from "react";
import { isTouchDevice } from "../core/input";
import { useGame } from "../core/store";
import { STRINGS } from "./strings";

const BANNER_MS = 4500;
const INCOMING_MS = 2500;

/**
 * The barrier fight's HUD (a secret): your HP as segments, the barrier's HP (or the
 * swarm's, one small bar each), a red flash when you're hit, and a banner at the end.
 */
export function FightHud() {
  const fight = useGame((s) => s.fight);
  const lang = useGame((s) => s.lang);
  const t = STRINGS[lang];

  // A herd announces itself: how many are coming (it doubles with every win).
  const herd = fight && !fight.result && fight.barriers.length > 1 ? fight.barriers.length : 0;
  const [incoming, setIncoming] = useState(0);
  useEffect(() => {
    if (!herd) return;
    setIncoming(herd);
    const timer = setTimeout(() => setIncoming(0), INCOMING_MS);
    return () => clearTimeout(timer);
  }, [herd]);

  // The end banner fades on its own.
  useEffect(() => {
    if (!fight?.result) return;
    const timer = setTimeout(() => useGame.getState().setFight(null), BANNER_MS);
    return () => clearTimeout(timer);
  }, [fight?.result]);

  if (!fight) return null;
  if (fight.result) {
    const text =
      fight.result === "won" ? (fight.round <= 1 ? t.fightWon : t.fightWonSwarm) : fight.result === "lost" ? t.fightLost : t.fightGaveUp;
    return (
      <div className={`fight-banner fight-${fight.result}`} role="status">
        {text}
      </div>
    );
  }
  const swarm = fight.barriers.length > 1;
  return (
    <div className="fight-hud" aria-live="off">
      {/* Keyed on HP: every hit remounts it, replaying the flash. */}
      {fight.playerHp < fight.maxHp && <div key={fight.playerHp} className="fight-hurt" aria-hidden="true" />}
      <div className="fight-row">
        <span className="fight-label">{t.hp}</span>
        <span className="fight-hp" aria-label={`${t.hp} ${fight.playerHp}/${fight.maxHp}`}>
          {Array.from({ length: fight.maxHp }, (_, i) => (
            <span key={i} className={i < fight.playerHp ? "on" : ""} />
          ))}
        </span>
      </div>
      <div className="fight-row">
        <span className="fight-label">{swarm ? t.barriers : t.barrier}</span>
        {/* A herd is one bar (all their HP together) and a head count. */}
        <span className={`fight-enemies${swarm ? " swarm" : ""}`}>
          <span className="fight-bar">
            <span style={{ width: `${(fight.barriers.reduce((a, b) => a + b, 0) / fight.barriers.length) * 100}%` }} />
          </span>
          {swarm && (
            <span className="fight-count">
              {fight.barriers.filter((hp) => hp > 0).length}/{fight.barriers.length}
            </span>
          )}
        </span>
      </div>
      {!isTouchDevice() && <p className="fight-hint">{t.shootHint}</p>}
      {incoming > 0 && (
        <div className="fight-banner fight-incoming" role="status">
          {t.herdIncoming.replace("{n}", String(incoming))}
        </div>
      )}
    </div>
  );
}
