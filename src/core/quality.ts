import { useCallback, useState } from "react";

/**
 * Adaptive quality (11A): step resolution all the way down first, and drop shadows only
 * as the last resort (shadows popping off mid-session is very visible).
 * Tiers: 0 = full, 1 = DPR ≤ 1.5, 2 = DPR 1, 3 = DPR 1 without shadows (floor).
 */
const TIERS = [
  { dpr: [1, 2] as [number, number], shadows: true },
  { dpr: [1, 1.5] as [number, number], shadows: true },
  { dpr: [1, 1] as [number, number], shadows: true },
  { dpr: [1, 1] as [number, number], shadows: false },
];

export const LOWEST_TIER = TIERS.length - 1;

export function useQuality() {
  const [tier, setTier] = useState(0);
  const onDecline = useCallback(() => setTier((t) => Math.min(t + 1, LOWEST_TIER)), []);
  const onIncline = useCallback(() => setTier((t) => Math.max(t - 1, 0)), []);
  const { dpr, shadows } = TIERS[tier]!;
  return { tier, dpr, shadows, onDecline, onIncline };
}
