import { localeForCountry } from "@/i18n/countries";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/i18n/locales";

const MAX_HEADER_LENGTH = 256;
const MAX_ENTRIES = 10;

/** Idioma base → idioma do site. `pt-PT` também vai para `pt-BR` por ora (plano I-1). */
const BY_LANGUAGE: Record<string, Locale> = { en: "en", es: "es", pt: "pt-BR" };

type Entry = { tag: string; q: number };

/**
 * Lê `Accept-Language` sem regex com retrocesso: corta em 256 caracteres,
 * aceita no máximo 10 entradas e ignora o que não entender.
 */
export function parseAcceptLanguage(header: string | null | undefined): Entry[] {
  if (typeof header !== "string") return [];
  const entries: Entry[] = [];
  const parts = header.slice(0, MAX_HEADER_LENGTH).split(",", MAX_ENTRIES);
  for (const part of parts) {
    const [rawTag, ...params] = part.split(";");
    const tag = (rawTag ?? "").trim().toLowerCase();
    if (tag === "" || tag === "*") continue;
    let q = 1;
    for (const param of params) {
      const [key, value] = param.split("=");
      if (key?.trim().toLowerCase() === "q") {
        const parsed = Number(value?.trim());
        q = Number.isFinite(parsed) ? Math.min(Math.max(parsed, 0), 1) : 0;
      }
    }
    if (q > 0) entries.push({ tag, q });
  }
  // Ordenação estável: empates de q mantêm a ordem do navegador.
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => b.entry.q - a.entry.q || a.index - b.index)
    .map(({ entry }) => entry);
}

export function localeFromAcceptLanguage(header: string | null | undefined): Locale | null {
  for (const { tag } of parseAcceptLanguage(header)) {
    const language = tag.split("-", 1)[0] ?? "";
    const locale = BY_LANGUAGE[language];
    if (locale) return locale;
  }
  return null;
}

export type NegotiationInput = {
  /** Valor cru do cookie `dino_locale`. */
  cookie?: string | null;
  /** País do cabeçalho confiável da plataforma, quando configurado. */
  country?: string | null;
  acceptLanguage?: string | null;
};

/**
 * Ordem (plano I-7): cookie válido → país do cabeçalho confiável → Accept-Language → `en`.
 * Função pura: o resultado é sempre um valor de `LOCALES`.
 */
export function negotiateLocale({ cookie, country, acceptLanguage }: NegotiationInput): Locale {
  if (isLocale(cookie)) return cookie;
  return localeForCountry(country) ?? localeFromAcceptLanguage(acceptLanguage) ?? DEFAULT_LOCALE;
}
