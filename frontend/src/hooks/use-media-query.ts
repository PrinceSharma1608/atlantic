"use client";

import { useEffect, useState } from "react";

/**
 * Subscribe to a CSS media query. Used strictly for structural switches
 * (e.g. Dialog <-> Sheet, Table <-> Card list) per RULES.md.
 */
export function useMediaQuery(query: string, defaultMatch = false): boolean {
  const [matches, setMatches] = useState<boolean>(defaultMatch);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }

    const mediaQuery = window.matchMedia(query);
    const update = () => setMatches(mediaQuery.matches);
    update();

    mediaQuery.addEventListener("change", update);
    return () => mediaQuery.removeEventListener("change", update);
  }, [query]);

  return matches;
}

/** True when viewport supports hover pointer (desktop/mouse), false on touch devices. */
export function useSupportsHover(): boolean {
  return useMediaQuery("(hover: hover) and (pointer: fine)", false);
}
