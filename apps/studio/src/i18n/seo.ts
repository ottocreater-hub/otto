import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LOCALES, OG_LOCALE, segmentOf, type Locale } from "@/i18n/locales";

/** Espanhol neutro: `es_ES` no og:locale e `es_419` (América Latina) entre as alternativas. */
const OG_ALTERNATES: Record<Locale, string[]> = {
  en: ["es_ES", "es_419", "pt_BR"],
  es: ["es_419", "en_US", "pt_BR"],
  "pt-BR": ["en_US", "es_ES", "es_419"],
};

/**
 * Metadados das páginas indexáveis (landing, lista de espera e privacidade): canonical do próprio idioma,
 * hreflang para os três, `x-default` na raiz (que negocia o idioma), og:image e twitter:image
 * por idioma com o texto alternativo traduzido. As URLs são relativas: `metadataBase` as completa.
 */
export async function localizedMetadata(
  locale: Locale,
  options: {
    path: "" | "/waitlist" | "/privacy";
    title: string;
    description: string;
    absoluteTitle?: boolean;
  },
): Promise<Metadata> {
  const { path, title, description } = options;
  const t = await getTranslations({ locale, namespace: "metadata" });
  const segment = segmentOf(locale);
  const url = `/${segment}${path}`;
  const image = { url: `/og/otto-${segment}.png`, width: 1200, height: 630, alt: t("ogAlt") };

  return {
    title: options.absoluteTitle ? { absolute: title } : title,
    description,
    alternates: {
      canonical: url,
      languages: {
        ...Object.fromEntries(LOCALES.map((l) => [l, `/${segmentOf(l)}${path}`])),
        "x-default": path || "/",
      },
    },
    openGraph: {
      type: "website",
      siteName: "Otto",
      title: options.absoluteTitle ? title : `${title} · Otto`,
      description,
      url,
      locale: OG_LOCALE[locale],
      alternateLocale: OG_ALTERNATES[locale],
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: options.absoluteTitle ? title : `${title} · Otto`,
      description,
      images: [{ url: image.url, alt: image.alt }],
    },
  };
}
