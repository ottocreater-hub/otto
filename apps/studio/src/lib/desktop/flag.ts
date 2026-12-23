/**
 * Marca do aplicativo de computador: `<html data-desktop="mac|win">`. É só aparência: qualquer navegador pode fingir
 * o user agent, então nunca libera dado, rota ou ação.
 */
import { isDesktopApp } from "@/lib/auth/desktop";

export type DesktopPlatform = "mac" | "win";

export function desktopPlatform(userAgent: string): DesktopPlatform | null {
  if (!isDesktopApp(userAgent)) return null;
  if (/Windows/.test(userAgent)) return "win";
  return /Mac/.test(userAgent) ? "mac" : null;
}

/**
 * A mesma regra, em texto fixo (sem dado interpolado), para rodar no `<head>` antes da primeira pintura. As páginas são
 * estáticas: ler o cabeçalho no layout as tornaria dinâmicas.
 */
export const DESKTOP_SCRIPT = `(function(){var u=navigator.userAgent;if(!/\\bOttoDesktop\\/[0-9]/.test(u))return;var p=/Windows/.test(u)?"win":/Mac/.test(u)?"mac":"";if(p)document.documentElement.setAttribute("data-desktop",p)})()`;
