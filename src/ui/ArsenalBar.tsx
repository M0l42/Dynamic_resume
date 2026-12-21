import { useEffect } from "react";
import { useArsenal } from "../core/arsenal";
import { useGame } from "../core/store";
import { WEAPONS, slotOf, type Weapon } from "../games/fight/arsenal";
import { STRINGS } from "./strings";

const ICON: Record<Weapon, string> = { fists: "✊", pistols: "🔫", brush: "🖌️", blade: "🗡️" };

/**
 * The arsenal (games/fight/arsenal.ts): once a weapon beyond your fists is unlocked, a bar of
 * slots 1-4 at the bottom right; the number keys switch (locked slots stay dim). A new
 * unlock shows a note for a few seconds.
 */
export function ArsenalBar() {
  const { unlocked, equipped, fresh, clearFresh } = useArsenal();
  const lang = useGame((s) => s.lang);
  const t = STRINGS[lang];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const m = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
      if (m && useGame.getState().mode.kind === "walk") useArsenal.getState().equipSlot(Number(m[1]));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!fresh) return;
    const id = setTimeout(clearFresh, 5000);
    return () => clearTimeout(id);
  }, [fresh, clearFresh]);

  if (unlocked.length < 2) return null;
  return (
    <>
      <div className="arsenal" role="toolbar" aria-label={t.arsenal}>
        {WEAPONS.map((w) => {
          const have = unlocked.includes(w);
          return (
            <button
              key={w}
              type="button"
              className={`arsenal-slot ${w === equipped ? "on" : ""}`}
              disabled={!have}
              aria-pressed={w === equipped}
              title={have ? t[`weapon_${w}`] : t.locked}
              onClick={() => useArsenal.getState().equipSlot(slotOf(w))}
            >
              <kbd>{slotOf(w)}</kbd>
              <span aria-hidden="true">{have ? ICON[w] : "🔒"}</span>
              <span className="sr-only">{have ? t[`weapon_${w}`] : t.locked}</span>
            </button>
          );
        })}
      </div>
      {fresh && (
        <div className="arsenal-note" role="status">
          {t.unlocked.replace("{weapon}", t[`weapon_${fresh}`]).replace("{key}", String(slotOf(fresh)))}
        </div>
      )}
    </>
  );
}
