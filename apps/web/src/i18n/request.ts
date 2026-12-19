import { getRequestConfig } from "next-intl/server";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/i18n/locales";

const MESSAGES = {
  en: () => import("../../messages/en.json"),
  es: () => import("../../messages/es.json"),
  "pt-BR": () => import("../../messages/pt-BR.json"),
} satisfies Record<Locale, () => Promise<{ default: object }>>;

/**
 * Configuração do next-intl por request. O idioma vem de `setRequestLocale(locale)`,
 * chamado no layout e na página de cada rota: nunca de cookies ou cabeçalhos, para as
 * páginas públicas continuarem estáticas. A negociação fica toda no `proxy.ts`.
 */
export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = isLocale(requested) ? requested : DEFAULT_LOCALE;
  return { locale, messages: (await MESSAGES[locale]()).default };
});
