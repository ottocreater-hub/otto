import { trustedCountryHeader } from "@/i18n/country-header";
import { negotiateLocale } from "@/i18n/negotiate";
import { LOCALE_COOKIE, type Locale } from "@/i18n/locales";

/** Valor do cookie `dino_locale` num cabeçalho `Cookie`, sem regex (o cabeçalho é do cliente). */
function cookieValue(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.slice(0, 4096).split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return null;
}

/**
 * Idioma da requisição para gravar em `scans.locale` e `projects.authorization_locale`: o mesmo
 * resolvedor da UI (proxy): cookie `dino_locale` (só se estiver na lista) → país do cabeçalho
 * confiável (`DINO_TRUSTED_COUNTRY_HEADER`) → `Accept-Language` → `en`. O resultado é sempre um
 * valor da allowlist; nunca o valor cru do cliente.
 */
export function requestLocale(request: Request): Locale {
  const countryHeader = trustedCountryHeader();
  return negotiateLocale({
    cookie: cookieValue(request.headers.get("cookie"), LOCALE_COOKIE),
    country: countryHeader ? request.headers.get(countryHeader) : null,
    acceptLanguage: request.headers.get("accept-language"),
  });
}
