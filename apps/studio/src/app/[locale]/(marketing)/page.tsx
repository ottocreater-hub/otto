import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FinalCta, Faq, Hero, HowItWorks, Places } from "@/components/marketing/landing";
import { resolveLocale } from "@/i18n/server";
import { localizedMetadata } from "@/i18n/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "metadata" });
  return localizedMetadata(locale, {
    path: "",
    title: t("title"),
    description: t("description"),
    absoluteTitle: true,
  });
}

export default async function LandingPage({ params }: PageProps<"/[locale]">) {
  await resolveLocale(params);
  return (
    <main className="flex-1">
      <Hero />
      <HowItWorks />
      <Places />
      <Faq />
      <FinalCta />
    </main>
  );
}
