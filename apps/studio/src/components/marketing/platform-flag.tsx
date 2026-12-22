"use client";

import { useLayoutEffect } from "react";
import { detectDesktopPlatform, PLATFORM_SCRIPT } from "@/lib/landing/platform";

/**
 * Diz ao CSS qual é o sistema (`<html data-os>`). No carregamento, o script roda antes da pintura;
 * na navegação por link ele não roda, e o efeito faz o mesmo.
 */
export function PlatformFlag() {
  useLayoutEffect(() => {
    document.documentElement.dataset.os = detectDesktopPlatform(
      navigator.userAgent,
      navigator.maxTouchPoints,
    );
  }, []);
  return (
    <script
      // Guia do Next "Preventing flash before hydration": no cliente o React não deve ver um script.
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: PLATFORM_SCRIPT }}
    />
  );
}
