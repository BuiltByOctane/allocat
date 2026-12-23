"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * An AI mode (Chat, Voice log, Bill log) is a screen inside the /chat tab,
 * not a route. Opening one pushes a history entry on the same URL, so the
 * Android back button and browser back close the mode and land on the AI
 * hub instead of leaving the tab. Returns the in-app back action, which goes
 * through the same history step so the entry never piles up.
 */
export function useModeBack(open: boolean, close: () => void): () => void {
  const pushed = useRef(false);
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    if (!open) return;
    // Guarded: React's dev double-run of effects must not push twice.
    if (!pushed.current) {
      window.history.pushState({ allocatAiMode: true }, "");
      pushed.current = true;
    }
    const onPop = () => {
      pushed.current = false;
      closeRef.current();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [open]);

  return useCallback(() => {
    if (pushed.current) window.history.back();
    else closeRef.current();
  }, []);
}
