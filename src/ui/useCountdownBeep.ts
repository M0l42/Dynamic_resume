import { useEffect } from "react";
import { play } from "../core/sfx";

/** Beeps on each number of a 3-2-1 (pass the number showing, or 0 when none is). */
export function useCountdownBeep(n: number) {
  useEffect(() => {
    if (n > 0) play("beep");
  }, [n]);
}
