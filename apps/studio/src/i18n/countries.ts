import type { Locale } from "@/i18n/locales";

/** Países cujo idioma principal é o português. */
const PORTUGUESE_COUNTRIES: ReadonlySet<string> = new Set(["BR", "PT"]);

/** Países de língua espanhola (ISO 3166-1 alpha-2). */
const SPANISH_COUNTRIES: ReadonlySet<string> = new Set([
  "AR",
  "BO",
  "CL",
  "CO",
  "CR",
  "CU",
  "DO",
  "EC",
  "ES",
  "GQ",
  "GT",
  "HN",
  "MX",
  "NI",
  "PA",
  "PE",
  "PR",
  "PY",
  "SV",
  "UY",
  "VE",
]);

const COUNTRY_PATTERN = /^[A-Z]{2}$/;

/**
 * Idioma sugerido por um código de país vindo do cabeçalho confiável da plataforma.
 * Valor fora do formato `AA` (ou país sem sugestão) devolve `null`: quem chama segue para a próxima etapa.
 */
export function localeForCountry(country: string | null | undefined): Locale | null {
  if (typeof country !== "string" || !COUNTRY_PATTERN.test(country)) return null;
  if (PORTUGUESE_COUNTRIES.has(country)) return "pt-BR";
  if (SPANISH_COUNTRIES.has(country)) return "es";
  return "en";
}
