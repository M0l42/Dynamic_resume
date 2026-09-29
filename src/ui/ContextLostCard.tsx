import { reloadKeepingPosition } from "../core/resumePoint";
import { useGame } from "../core/store";
import { url } from "../core/url";
import { resumePath } from "../content/renderResume";
import { STRINGS } from "./strings";

/**
 * Shown while the WebGL context is lost (6A). If the browser hasn't restored it by the
 * time the visitor taps, we reload in place (position kept) rather than leave a black canvas.
 */
export function ContextLostCard() {
  const lost = useGame((s) => s.contextLost);
  const lang = useGame((s) => s.lang);
  if (!lost) return null;
  const t = STRINGS[lang];
  return (
    <div className="context-lost" role="alertdialog" aria-modal="true" aria-labelledby="ctx-heading">
      <p id="ctx-heading">{t.contextLost}</p>
      <button type="button" onClick={() => useGame.getState().contextLost && reloadKeepingPosition()}>
        {t.resumeWorld}
      </button>
      <a href={url(resumePath(lang))}>{t.resume}</a>
    </div>
  );
}
