import { useEffect, useRef, useState } from "react";
import { play } from "../core/sfx";
import { useGame } from "../core/store";
import { canOrder, menuFor, toggleItem, trayOf, voteOf } from "../games/restaurant/logic";
import { PLAN } from "../world/plan";
import { STRINGS } from "./strings";

/**
 * The till's order screen (the burger joint): pick a burger meal and extras, place the order.
 * The meal you pick is your vote (kept in this browser); a tray with the order appears on the counter.
 */
export default function OrderPanel({ till, onExit }: { till: string; onExit: () => void }) {
  const lang = useGame((s) => s.lang);
  const lastVote = useGame((s) => s.vote);
  const t = STRINGS[lang];
  const choices = PLAN.restaurant?.choices ?? [];
  const menu = menuFor(choices);
  const [selected, setSelected] = useState<string[]>([]);
  const [hint, setHint] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.focus();
    return () => previous?.focus?.();
  }, []);

  const toggle = (id: string) => {
    setSelected((s) => toggleItem(s, id, menu));
    setHint(false);
    play("click");
  };
  const place = () => {
    if (!canOrder(selected)) {
      setHint(true);
      return;
    }
    const name = voteOf(selected, menu);
    const items = menu.filter((m) => selected.includes(m.id)).map((m) => m[lang]);
    const number = useGame.getState().orders + 1;
    const text = [t.orderReady.replace("{n}", String(number)).replace("{items}", items.join(", ")), ...(name ? [t.orderVoted.replace("{name}", name)] : [])].join(" · ");
    useGame.getState().placeOrder(till, trayOf(selected, menu), name, text);
    play("rep");
    onExit();
  };
  // The number keys pick items too (1 is the first on the list).
  const onKeyDown = (e: React.KeyboardEvent) => {
    const n = /^Digit([1-9])$/.exec(e.code)?.[1];
    if (n && menu[Number(n) - 1]) toggle(menu[Number(n) - 1]!.id);
  };

  return (
    <div ref={dialog} className="panel panel-career" role="dialog" aria-modal="true" aria-labelledby="order-heading" tabIndex={-1} onKeyDown={onKeyDown}>
      <h2 id="order-heading" className="panel-heading">{t.orderHeading}</h2>
      <p className="panel-fact">{t.orderMenuHint}</p>
      {lastVote && <p className="panel-meta">{t.orderLastVote}: {lastVote}</p>}
      <ul className="order-menu">
        {menu.map((m, i) => (
          <li key={m.id}>
            <button type="button" className={`order-item order-${m.kind}`} aria-pressed={selected.includes(m.id)} onClick={() => toggle(m.id)}>
              <kbd>{i + 1}</kbd>
              <span className="order-name">{m[lang]}</span>
              {m.kind === "meal" && <span className="order-tag">{t.orderVoteTag}</span>}
            </button>
          </li>
        ))}
      </ul>
      {hint && <p className="panel-meta" role="status">{t.orderNothing}</p>}
      <div className="panel-actions">
        <button type="button" onClick={place}>{t.orderPlace}</button>
        <button type="button" onClick={onExit}><kbd>Esc</kbd> {t.back}</button>
      </div>
    </div>
  );
}
