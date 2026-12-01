import { useEffect, useRef, type RefObject } from "react";

/**
 * Sets `pressed` when a toy's switch (its flip counter in the store) really changes.
 * Comparing with the value seen at mount, not skipping the first effect run: StrictMode
 * runs effects twice on mount, so "skip the first run" counted the second as a press
 * and games started on their own.
 */
export function usePressOnFlip(flips: unknown, pressed: RefObject<boolean>) {
  const seen = useRef(flips);
  useEffect(() => {
    if (seen.current !== flips) pressed.current = true;
    seen.current = flips;
  }, [flips, pressed]);
}
