import { useEffect, useState } from "react";
import { reloadKeepingPosition } from "../core/resumePoint";
import { useGame } from "../core/store";
import { url } from "../core/url";
import { fetchDeployed, isStale } from "../core/version";
import { STRINGS } from "./strings";

const CHECK_EVERY_MS = 5 * 60_000;

/** Checks the deployed version now (also exposed to tests through the test hook). */
export const versionCheck = { run: async () => false };

/**
 * "New version available · Reload" (5A). Checks on an interval and whenever the tab comes
 * back into view; the reload keeps the visitor's position. Quiet in dev (no version file).
 */
export function UpdateToast() {
  const lang = useGame((s) => s.lang);
  const [stale, setStale] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      const found = isStale(await fetchDeployed(url("version.json")));
      if (found && !cancelled) setStale(true);
      return found;
    };
    versionCheck.run = check;
    const timer = setInterval(check, CHECK_EVERY_MS);
    const onVisible = () => document.visibilityState === "visible" && void check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  if (!stale) return null;
  const t = STRINGS[lang];
  return (
    <div className="update-toast" role="status">
      <span>{t.newVersion}</span>
      <button type="button" onClick={() => reloadKeepingPosition()}>
        {t.reload}
      </button>
    </div>
  );
}
