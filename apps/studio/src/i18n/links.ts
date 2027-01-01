import { segmentOf, type Locale } from "@/i18n/locales";

/**
 * Links entre páginas, calculados no servidor a partir de rotas conhecidas (nunca de dado do cliente).
 * Landing e lista de espera têm prefixo de idioma. Login, cadastro e app ficam sem prefixo:
 * a landing aponta para `/{idioma}/login`, e o proxy grava o cookie e cai em `/login`.
 * Use `<a>`, não `<Link>`: a navegação do cliente é um `fetch`, que o proxy trata como prefetch e não grava o idioma.
 */
export function landingHref(locale: Locale, hash?: string): string {
  return `/${segmentOf(locale)}${hash ? `#${hash}` : ""}`;
}

export function waitlistHref(locale: Locale): string {
  return `/${segmentOf(locale)}/waitlist`;
}

export function privacyHref(locale: Locale): string {
  return `/${segmentOf(locale)}/privacy`;
}

export type AccountPath = "/login" | "/signup" | "/board";

export function accountHref(locale: Locale, path: AccountPath): string {
  return `/${segmentOf(locale)}${path}`;
}
