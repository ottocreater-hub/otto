import type { Locale, Strings } from "./i18n";

/** Cores do site, para a janela não piscar nem destoar antes de ele carregar. */
export const COLORS = {
  light: {
    background: "#ffffff",
    text: "#1d1b22",
    muted: "#6a6573",
    accent: "#6d3fe0",
    accentText: "#5f2fd0",
    sidebar: "#f7f6f9",
    border: "#e9e7ed",
  },
  dark: {
    background: "#17141d",
    text: "#f1eff5",
    muted: "#a8a2b4",
    accent: "#ab8ffb",
    accentText: "#c4b1fd",
    sidebar: "#131019",
    border: "#2d2836",
  },
};

type Status =
  | { kind: "loading" }
  | { kind: "offline"; retryUrl: string }
  | { kind: "sign-in"; openUrl: string; cancelUrl: string }
  | { kind: "sign-in-failed"; retryUrl: string; backUrl: string; busy?: boolean };

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const link = (href: string, label: string, secondary = false) =>
  `<a${secondary ? ' class="secondary"' : ""} href="${escapeHtml(href)}">${escapeHtml(label)}</a>`;

const message = (title: string, text: string, links: string) => ({
  title,
  content: `<h1>${escapeHtml(title)}</h1>
    <p class="selectable">${escapeHtml(text)}</p>
    ${links}`,
});

function body(status: Status, t: Strings) {
  switch (status.kind) {
    case "loading":
      // O texto só aparece depois de 1 segundo, para não piscar quando o site responde logo.
      return {
        title: t.loading,
        content: `<p class="later" role="status">${escapeHtml(t.loading)}</p>`,
      };
    case "offline":
      return message(t.offlineTitle, t.offlineBody, link(status.retryUrl, t.retry));
    case "sign-in":
      return message(
        t.signInTitle,
        t.signInBody,
        link(status.openUrl, t.openAgain) + link(status.cancelUrl, t.cancel, true),
      );
    case "sign-in-failed":
      return message(
        t.signInFailedTitle,
        status.busy ? t.signInBusyBody : t.signInFailedBody,
        link(status.retryUrl, t.retry) + link(status.backUrl, t.back, true),
      );
  }
}

const variables = (colors: typeof COLORS.light, onAccent: string) =>
  `--bg: ${colors.background}; --fg: ${colors.text}; --muted: ${colors.muted}; --accent: ${colors.accent}; --accent-text: ${colors.accentText}; --sidebar: ${colors.sidebar}; --border: ${colors.border}; --on-accent: ${onAccent};`;

/**
 * Moldura da tela: `column` é a coluna centralizada da entrada; `sidebar` deixa o lugar da barra
 * lateral, para quem já entrou não ver a janela mudar de forma quando o site chega.
 */
export type Frame = "column" | "sidebar";

/**
 * Telas do próprio aplicativo (abrindo, sem internet e entrada pelo navegador). Não têm script: os
 * botões são links comuns, que passam pelas mesmas regras de navegação das outras páginas.
 */
export function statusPage(
  status: Status,
  t: Strings,
  locale: Locale,
  mascot: string,
  frame: Frame = "column",
): string {
  const { title, content } = body(status, t);

  // A faixa do topo arrasta a janela, como no site; nada clicável fica sobre ela.
  const html = `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<title>${escapeHtml(title)}</title>
<style>
  :root { color-scheme: light dark; ${variables(COLORS.light, "#fff")} --strip: max(48px, env(titlebar-area-height, 48px)); --side: 248px; }
  @media (prefers-color-scheme: dark) {
    :root { ${variables(COLORS.dark, "#1a0b3d")} }
  }
  @media (max-width: 1023px) { :root { --side: 208px; } }
  html { overscroll-behavior: none; }
  body { margin: 0; min-height: 100vh; display: flex; background: var(--bg); color: var(--fg); font: 15px/22px system-ui, sans-serif; text-align: center; cursor: default; user-select: none; }
  .drag { position: fixed; inset: 0 0 auto; height: var(--strip); -webkit-app-region: drag; }
  .side { flex: none; width: var(--side); border-right: 1px solid var(--border); background: var(--sidebar); }
  @media (max-width: 639px) { .side { display: none; } }
  main { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: var(--strip) 24px; }
  main > * { max-width: 360px; }
  img { width: 104px; height: 104px; object-fit: contain; -webkit-user-drag: none; }
  h1 { font-size: 24px; line-height: 30px; font-weight: 600; margin: 16px 0 0; text-wrap: balance; }
  p { color: var(--muted); margin: 6px 0 0; }
  .selectable { user-select: text; cursor: auto; }
  .later { visibility: hidden; animation: appear 0s 1s forwards; margin-top: 16px; }
  @keyframes appear { to { visibility: visible; } }
  a { display: flex; align-items: center; justify-content: center; width: 100%; min-height: 44px; margin-top: 24px; border-radius: 10px; background: var(--accent); color: var(--on-accent); font-weight: 600; text-decoration: none; cursor: default; -webkit-app-region: no-drag; -webkit-user-drag: none; }
  .side ~ main a { width: auto; min-width: 120px; padding: 0 16px; box-sizing: border-box; }
  a.secondary { min-height: 36px; margin-top: 8px; background: none; color: var(--accent-text); }
  a:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
</style>
</head>
<body>
  ${frame === "sidebar" ? '<div class="side"></div>\n  ' : ""}<div class="drag"></div>
  <main>
    <img src="${escapeHtml(mascot)}" alt="" draggable="false">
    ${content}
  </main>
</body>
</html>`;

  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}
