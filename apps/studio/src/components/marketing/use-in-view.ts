"use client";

import { useCallback, useState, useSyncExternalStore } from "react";

/** `[ref, visto]`: vira `true` quando o elemento entra na tela (uma vez). */
export function useInView<T extends Element>(threshold = 0.25): [(el: T | null) => void, boolean] {
  const [seen, setSeen] = useState(false);
  const ref = useCallback(
    (el: T | null) => {
      if (!el) return;
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            setSeen(true);
            observer.disconnect();
          }
        },
        { threshold },
      );
      observer.observe(el);
      return () => observer.disconnect();
    },
    [threshold],
  );
  return [ref, seen];
}

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

/** `true` quando a pessoa pediu menos movimento. No servidor assume `false`. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}
