/**
 * Idiomas do site. `en` é o padrão e a fonte dos textos.
 * No URL o segmento é `en`, `es` ou `pt`; em `<html lang>` e em hreflang vão `en`, `es` e `pt-BR`.
 */
export const LOCALES = ["en", "es", "pt-BR"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";

/** Cookie com a escolha manual de idioma (não é segredo). */
export const LOCALE_COOKIE = "dino_locale";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

const SEGMENT_BY_LOCALE: Record<Locale, string> = { en: "en", es: "es", "pt-BR": "pt" };

/** Segmentos de URL aceitos, na ordem de `LOCALES`. */
export const LOCALE_SEGMENTS: readonly string[] = LOCALES.map(
  (locale) => SEGMENT_BY_LOCALE[locale],
);

/** Valor de `og:locale` por idioma (o Open Graph pede o país). */
export const OG_LOCALE: Record<Locale, string> = { en: "en_US", es: "es_ES", "pt-BR": "pt_BR" };

/** Nome de cada idioma na própria língua, e o código curto do botão fechado. Nunca bandeiras. */
export const LOCALE_NAMES: Record<Locale, { name: string; short: string }> = {
  en: { name: "English", short: "EN" },
  es: { name: "Español", short: "ES" },
  "pt-BR": { name: "Português", short: "PT" },
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

export function segmentOf(locale: Locale): string {
  return SEGMENT_BY_LOCALE[locale];
}

/** `pt` → `pt-BR`. Qualquer outra coisa (inclusive `pt-BR` no URL) → `null`. */
export function localeFromSegment(segment: unknown): Locale | null {
  if (typeof segment !== "string") return null;
  return LOCALES.find((locale) => SEGMENT_BY_LOCALE[locale] === segment) ?? null;
}
