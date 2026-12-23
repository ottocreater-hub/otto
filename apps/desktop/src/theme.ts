/**
 * A janela segue o tema escolhido no site, não o do computador. O site guarda a escolha em
 * `localStorage.theme` (next-themes) e troca a classe do `<html>`. O processo principal lê isso
 * num mundo isolado: a página não ganha ponte nem função nova.
 */
export type ThemeSource = "light" | "dark" | "system";

/** Padrão do `apps/studio` para quem nunca escolheu (`defaultTheme="light"`). */
export const SITE_DEFAULT_THEME: ThemeSource = "light";

export function themeFrom(stored: unknown): ThemeSource {
  return stored === "dark" || stored === "system" ? stored : SITE_DEFAULT_THEME;
}

/**
 * Código que termina quando a escolha guardada for diferente de `known`: já na primeira vez, ou
 * quando o site mexer na classe do `<html>`, o que ele faz a cada troca de tema.
 */
export function themeWatchScript(known: string | null): string {
  return `new Promise((resolve) => {
  const observer = new MutationObserver(() => check());
  const check = () => {
    const stored = localStorage.getItem("theme") ?? "";
    if (stored === ${JSON.stringify(known)}) return;
    observer.disconnect();
    resolve(stored);
  };
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  check();
})`;
}
