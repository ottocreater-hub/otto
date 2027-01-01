import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LegalText } from "@/components/legal/legal-text";
import { localizedMetadata } from "@/i18n/seo";
import { resolveLocale } from "@/i18n/server";
import { PRIVACY_TEXT, PRIVACY_UPDATED_ON } from "@/lib/legal/privacy-text";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/privacy">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "pageTitles" });
  const tSite = await getTranslations({ locale, namespace: "metadata" });
  return localizedMetadata(locale, {
    path: "/privacy",
    title: t("privacy"),
    description: tSite("description"),
  });
}

/** Página pública: o texto aprovado, no idioma do endereço. */
export default async function PrivacyPage({ params }: PageProps<"/[locale]/privacy">) {
  const locale = await resolveLocale(params);
  const date = PRIVACY_UPDATED_ON
    ? new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(
        new Date(PRIVACY_UPDATED_ON),
      )
    : "[DATA]";
  return (
    <main className="mx-auto w-full max-w-[720px] px-5 py-10 text-[15px] leading-6 text-muted-foreground md:py-16 [&_h1]:text-foreground [&_h2]:text-foreground">
      <LegalText source={PRIVACY_TEXT[locale].replace("[DATA]", date)} />
    </main>
  );
}
