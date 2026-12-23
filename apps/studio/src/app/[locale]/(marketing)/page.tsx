import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Arms, FinalCta, Faq, Features, Hero, HowItWorks } from "@/components/marketing/landing";
import { DownloadSection } from "@/components/marketing/downloads";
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
      <Arms />
      <HowItWorks />
      <Features />
      <DownloadSection />
      <Faq />
      <FinalCta />
    </main>
  );
}
