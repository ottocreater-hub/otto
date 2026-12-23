import type { Locale, Strings } from "./i18n";

/** Cores do site, para a janela não piscar nem destoar antes de ele carregar. */
export const COLORS = {
  light: { background: "#ffffff", text: "#1d1b22", muted: "#6a6573", accent: "#6d3fe0" },
  dark: { background: "#17141d", text: "#f1eff5", muted: "#a8a2b4", accent: "#ab8ffb" },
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
    <p>${escapeHtml(text)}</p>
    ${links}`,
});

function body(status: Status, t: Strings) {
  switch (status.kind) {
    case "loading":
      return { title: t.loading, content: `<p role="status">${escapeHtml(t.loading)}</p>` };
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

/**
 * Telas do próprio aplicativo (abrindo, sem internet e entrada pelo navegador). Não têm script: os
 * botões são links comuns, que passam pelas mesmas regras de navegação das outras páginas.
 */
export function statusPage(status: Status, t: Strings, locale: Locale, mascot: string): string {
  const { light, dark } = COLORS;
  const { title, content } = body(status, t);

  const html = `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<title>${escapeHtml(title)}</title>
<style>
  :root { color-scheme: light dark; --bg: ${light.background}; --fg: ${light.text}; --muted: ${light.muted}; --accent: ${light.accent}; --on-accent: #fff; }
  @media (prefers-color-scheme: dark) {
    :root { --bg: ${dark.background}; --fg: ${dark.text}; --muted: ${dark.muted}; --accent: ${dark.accent}; --on-accent: #1a0b3d; }
  }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: var(--bg); color: var(--fg); font: 15px/1.5 system-ui, sans-serif; text-align: center; }
  main { padding: 24px; max-width: 360px; }
  img { width: 200px; height: 200px; object-fit: contain; }
  h1 { font-size: 22px; margin: 16px 0 4px; }
  p { color: var(--muted); margin: 8px 0 0; }
  a { display: inline-block; margin-top: 24px; padding: 11px 24px; border-radius: 999px; background: var(--accent); color: var(--on-accent); font-weight: 600; text-decoration: none; }
  a.secondary { display: block; margin-top: 12px; padding: 4px; background: none; color: var(--muted); }
  a:focus-visible { outline: 3px solid var(--fg); outline-offset: 2px; }
</style>
</head>
<body>
  <main>
    <img src="${escapeHtml(mascot)}" alt="">
    ${content}
  </main>
</body>
</html>`;

  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}
