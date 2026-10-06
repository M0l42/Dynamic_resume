import { Component, Suspense, lazy, useState, type ComponentType, type ReactNode } from "react";
import { reloadKeepingPosition } from "../core/resumePoint";
import { useGame } from "../core/store";
import { ORDER_PREFIX } from "../games/restaurant/logic";
import OrderPanel from "../ui/OrderPanel";
import { STRINGS } from "../ui/strings";
import { exhibitById } from "../world/plan";
import { isStaleChunkError, loadWithRetry } from "./loadExhibit";
import { EXHIBIT_LOADERS, type ExhibitComponentProps } from "./registry";

/**
 * Hosts the open exhibit (DOM layer over the dimmed world). Each exhibit is isolated:
 * a failed download or render shows "Out of order" for that exhibit only (5A).
 */
export function ExhibitHost() {
  const mode = useGame((s) => s.mode);
  const [attempt, setAttempt] = useState(0);
  if (mode.kind !== "exhibit") return null;
  const exit = () => useGame.getState().dispatch({ type: "BACK" });
  return (
    <div className="panel-layer">
      <div className="panel-scrim" onClick={exit} aria-hidden="true" />
      <ExhibitBoundary key={`${mode.id}:${attempt}`} id={mode.id} onRetry={() => setAttempt((n) => n + 1)} onExit={exit}>
        <Suspense fallback={<div className="panel panel-skeleton" aria-busy="true" />}>
          {mode.id.startsWith(ORDER_PREFIX) ? <OrderPanel till={mode.id.slice(ORDER_PREFIX.length)} onExit={exit} /> : <LazyExhibit id={mode.id} attempt={attempt} onExit={exit} />}
        </Suspense>
      </ExhibitBoundary>
    </div>
  );
}

/**
 * lazy() components must outlive renders: a component that suspends before its first
 * mount loses its hooks state, so creating lazy() inside useMemo made a new pending
 * wrapper on every retry and suspended forever. Cache per kind + attempt instead;
 * a new attempt number ("Try again") gets a fresh lazy() that re-requests the chunk.
 */
const lazyCache = new Map<string, ComponentType<ExhibitComponentProps>>();
function lazyExhibit(kind: keyof typeof EXHIBIT_LOADERS, attempt: number) {
  const key = `${kind}:${attempt}`;
  let Exhibit = lazyCache.get(key);
  if (!Exhibit) {
    Exhibit = lazy(() => loadWithRetry(EXHIBIT_LOADERS[kind]));
    lazyCache.set(key, Exhibit);
  }
  return Exhibit;
}

function LazyExhibit({ id, attempt, onExit }: { id: string; attempt: number; onExit: () => void }) {
  const Exhibit = lazyExhibit(exhibitById.get(id)?.kind ?? "project", attempt);
  return <Exhibit id={id} onExit={onExit} />;
}

type BoundaryProps = { children: ReactNode; id: string; onRetry: () => void; onExit: () => void };

class ExhibitBoundary extends Component<BoundaryProps, { error: unknown }> {
  state = { error: null as unknown };
  static getDerivedStateFromError(error: unknown) {
    return { error };
  }
  render() {
    if (this.state.error === null) return this.props.children;
    return (
      <OutOfOrder
        id={this.props.id}
        chunkFailed={isStaleChunkError(this.state.error)}
        onRetry={this.props.onRetry}
        onExit={this.props.onExit}
      />
    );
  }
}

type OutOfOrderProps = { id: string; chunkFailed: boolean; onRetry: () => void; onExit: () => void };

function OutOfOrder({ id, chunkFailed, onRetry, onExit }: OutOfOrderProps) {
  const lang = useGame((s) => s.lang);
  const t = STRINGS[lang];
  return (
    <div className="panel panel-error" role="alertdialog" aria-modal="true" aria-labelledby="ooo-heading">
      <h2 id="ooo-heading" className="panel-heading">{t.outOfOrder}</h2>
      <div className="panel-actions">
        {/* A failed chunk download can't be retried in place: Chrome caches the failed
            import() for that URL (dropped connection and redeployed chunk look the same).
            Reloading keeps the visitor's position and reopens this exhibit. A render error
            (chunk loaded fine) can simply be retried. */}
        {chunkFailed ? (
          <button type="button" onClick={() => reloadKeepingPosition(id)}>{t.reload}</button>
        ) : (
          <button type="button" onClick={onRetry}>{t.retry}</button>
        )}
        <button type="button" onClick={onExit}>
          <kbd>Esc</kbd> {t.back}
        </button>
      </div>
    </div>
  );
}
