import { bodies } from "./bodies";

/**
 * Where the visitor was, saved across one reload (5A new-version toast, 6A context loss):
 * reloading shouldn't throw them back to spawn. Read once, then cleared.
 */
const KEY = "playable-resume:resume-point";
export type ResumePoint = { position: [number, number, number]; yaw: number; exhibit?: string };

export function saveResumePoint(exhibit?: string) {
  try {
    const p = bodies.walker?.currPos ?? bodies.focus;
    const point: ResumePoint = { position: [p.x, p.y + 0.5, p.z], yaw: bodies.walkYaw, exhibit };
    sessionStorage.setItem(KEY, JSON.stringify(point));
  } catch {
    // Storage blocked: the reload just starts at spawn.
  }
}

export function takeResumePoint(): ResumePoint | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    sessionStorage.removeItem(KEY);
    const point = JSON.parse(raw) as ResumePoint;
    return Array.isArray(point.position) && point.position.every(Number.isFinite) ? point : null;
  } catch {
    return null;
  }
}

/** Reloads in place; if an exhibit was open (or failing to open), it reopens after the reload. */
export function reloadKeepingPosition(exhibit?: string) {
  saveResumePoint(exhibit);
  location.reload();
}
