"use client";

import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";

/** Android build number (null on the web or when unknown, undefined while loading). */
export function useNativeBuild(): number | null | undefined {
  const native = Capacitor.isNativePlatform();
  const [build, setBuild] = useState<number | null | undefined>(native ? undefined : null);
  useEffect(() => {
    if (!native) return;
    let cancelled = false;
    import("@capacitor/app")
      .then(({ App }) => App.getInfo())
      .then((info) => {
        if (!cancelled) setBuild(Number(info.build) || null);
      })
      .catch(() => {
        if (!cancelled) setBuild(null);
      });
    return () => {
      cancelled = true;
    };
  }, [native]);
  return build;
}
