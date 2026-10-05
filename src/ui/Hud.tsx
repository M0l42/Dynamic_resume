import resume from "../content/resume.json" with { type: "json" };
import { resumePath } from "../content/renderResume";
import { url } from "../core/url";
import { useGame } from "../core/store";
import { STRINGS } from "./strings";

/** Persistent corner HUD (D4): who this is, and the two exits, always one tap away. */
export function Hud() {
  const lang = useGame((s) => s.lang);
  const setLang = useGame((s) => s.setLang);
  const muted = useGame((s) => s.muted);
  const toggleMuted = useGame((s) => s.toggleMuted);
  const t = STRINGS[lang];
  const other = lang === "en" ? "fr" : "en";
  return (
    <header className="hud">
      <div className="hud-id">
        <p className="hud-name">{resume.person.name}</p>
        <p className="hud-role">{resume.person.role[lang]}</p>
      </div>
      <nav className="hud-links" aria-label={t.resume}>
        <a href={url(resumePath(lang))}>{t.resume}</a>
        <a className="hud-extra" href={`mailto:${resume.person.email}`}>{t.contact}</a>
        <button type="button" className="hud-extra" aria-label={muted ? t.unmute : t.mute} aria-pressed={muted} onClick={toggleMuted}>
          {muted ? "🔇" : "🔊"}
        </button>
        <button type="button" className="hud-extra" aria-label={t.switchLangLabel} onClick={() => setLang(other)}>
          {t.switchLang}
        </button>
      </nav>
    </header>
  );
}
