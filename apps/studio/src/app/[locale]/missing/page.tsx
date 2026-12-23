import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { localeFromSegment } from "@/i18n/locales";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/missing">): Promise<Metadata> {
  const locale = localeFromSegment((await params).locale);
  if (!locale) return {};
  const t = await getTranslations({ locale, namespace: "pageNotFound" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * Para onde o proxy reescreve os endereços sem tela. O `notFound()` na pré-geração é o que dá o status 404: status
 * posto pelo proxy se perde numa página pré-gerada.
 */
export default function MissingPage() {
  notFound();
}
