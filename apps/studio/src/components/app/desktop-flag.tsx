"use client";

import { useLayoutEffect } from "react";
import { DESKTOP_SCRIPT, desktopPlatform } from "@/lib/desktop/flag";

/**
 * Diz ao CSS que a página está no aplicativo (`<html data-desktop>`). No carregamento, o script roda antes da pintura;
 * quando o React refaz o `<html>` (troca de idioma por navegação), o efeito faz o mesmo.
 */
export function DesktopFlag() {
  useLayoutEffect(() => {
    const platform = desktopPlatform(navigator.userAgent);
    if (platform) document.documentElement.dataset.desktop = platform;
  });
  return (
    <script
      // Guia do Next "Preventing flash before hydration": no cliente o React não deve ver um script.
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: DESKTOP_SCRIPT }}
    />
  );
}
