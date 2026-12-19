import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Checks } from "@/components/marketing/checks";
import { DemoReport } from "@/components/marketing/demo-report-window";
import { Evidence } from "@/components/marketing/evidence";
import { Faq } from "@/components/marketing/faq";
import { FinalCta } from "@/components/marketing/final-cta";
import { Hero } from "@/components/marketing/hero";
import { Honesty } from "@/components/marketing/honesty";
import { HowItWorks } from "@/components/marketing/how-it-works";
import { Pricing, SHOW_PRICING } from "@/components/marketing/pricing";
import { Container } from "@/components/marketing/section-heading";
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
      <noscript>
        <style>{"[data-reveal]{opacity:1!important}"}</style>
      </noscript>
      <Hero />
      <Container>
        <DemoReport />
      </Container>
      <HowItWorks />
      <Checks />
      <Evidence />
      <Honesty />
      {SHOW_PRICING ? <Pricing /> : null}
      <Faq />
      <FinalCta />
    </main>
  );
}
