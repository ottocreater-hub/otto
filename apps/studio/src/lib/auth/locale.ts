import { cookies, headers } from "next/headers";
import { trustedCountryHeader } from "@/i18n/country-header";
import { LOCALE_COOKIE, type Locale } from "@/i18n/locales";
import { negotiateLocale } from "@/i18n/negotiate";

/**
 * Idioma de quem está se cadastrando, resolvido do mesmo jeito que o proxy (cookie, país do
 * cabeçalho confiável, Accept-Language, `en`). Sempre um valor de `LOCALES`: nunca o texto cru do
 * cliente, porque vai para `user_metadata.locale` e escolhe o template do e-mail.
 */
export async function requestLocale(): Promise<Locale> {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const countryHeader = trustedCountryHeader();
  return negotiateLocale({
    cookie: cookieStore.get(LOCALE_COOKIE)?.value,
    country: countryHeader ? headerStore.get(countryHeader) : null,
    acceptLanguage: headerStore.get("accept-language"),
  });
}
