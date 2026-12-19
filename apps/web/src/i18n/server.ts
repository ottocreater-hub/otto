import { notFound } from "next/navigation";
import type { Messages } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { localeFromSegment, type Locale } from "@/i18n/locales";

/**
 * Lê o segmento `[locale]` dos params, responde 404 se for inválido e fixa o idioma do request
 * (necessário em todo layout e página, que renderizam em paralelo, para as rotas ficarem estáticas).
 */
export async function resolveLocale(params: Promise<{ locale: string }>): Promise<Locale> {
  const locale = localeFromSegment((await params).locale);
  if (!locale) notFound();
  setRequestLocale(locale);
  return locale;
}

/** Título da aba de uma página (`pageTitles.<chave>` em messages/*.json), no idioma da rota. */
export async function pageTitle(
  params: Promise<{ locale: string }>,
  key: keyof Messages["pageTitles"],
): Promise<string> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "pageTitles" });
  return t(key);
}
