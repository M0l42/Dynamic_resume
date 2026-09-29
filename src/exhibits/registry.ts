import type { ComponentType } from "react";
import type { ExhibitKind } from "../world/worldPlan";

/**
 * Exhibit contract (eng review): every interactive thing in the world renders from a
 * lazily loaded chunk, keyed by kind. M1 exhibits are all content panels (D5); mini-games
 * register their own kinds in later milestones (M3+), each as its own chunk.
 */
export type ExhibitComponentProps = { id: string; onExit: () => void };
export type ExhibitModule = { default: ComponentType<ExhibitComponentProps> };

const contentPanel = () => import("./ContentPanel");

export const EXHIBIT_LOADERS: Record<ExhibitKind, () => Promise<ExhibitModule>> = {
  career: contentPanel,
  study: contentPanel,
  place: contentPanel,
  project: contentPanel,
  hobby: contentPanel,
  secret: contentPanel,
};
