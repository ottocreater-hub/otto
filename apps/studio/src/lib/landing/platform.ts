/** Sistema de quem está na landing, para escolher o arquivo certo. `other`: nada para baixar. */
export type DesktopPlatform = "mac" | "windows" | "other";

/**
 * Vai inteira para o `<script>` da landing (por `toString`), então não pode usar nada de fora dela.
 * O iPad se apresenta como Mac: o que o entrega é a tela de toque.
 */
export function detectDesktopPlatform(userAgent: string, maxTouchPoints: number): DesktopPlatform {
  if (/iPhone|iPad|iPod|Android|Windows Phone/i.test(userAgent)) return "other";
  if (/Windows NT/.test(userAgent)) return "windows";
  if (/Macintosh/.test(userAgent)) return maxTouchPoints > 1 ? "other" : "mac";
  return "other";
}

/** Marca `<html data-os="...">` antes da primeira pintura, sem esperar o React. */
export const PLATFORM_SCRIPT = `document.documentElement.dataset.os=(${detectDesktopPlatform.toString()})(navigator.userAgent,navigator.maxTouchPoints)`;
