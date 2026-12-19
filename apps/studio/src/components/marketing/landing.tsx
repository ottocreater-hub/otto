import {
  ArrowRight,
  CalendarDays,
  FileText,
  Plug,
  SquareKanban,
  Sparkles,
  MessageSquare,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { DinoMark } from "@/components/brand/dino-mark";
import { DinoMascot } from "@/components/brand/dino-mascot";
import { HeroDemo } from "@/components/marketing/hero-demo";
import { Reveal } from "@/components/marketing/reveal";
import { Container, SectionHeading } from "@/components/marketing/section-heading";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { accountHref } from "@/i18n/links";

export function Hero() {
  const t = useTranslations("studio.landing");
  const locale = useLocale();
  return (
    <section
      id="top"
      className="relative overflow-hidden pt-32 pb-16 text-center md:pt-44 md:pb-24"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-24 left-1/2 size-[900px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(139_92_246/0.18),transparent)] blur-3xl"
      />
      <Container className="relative">
        <Badge
          variant="outline"
          className="h-8 gap-2 rounded-full bg-card/60 px-3 text-sm font-medium text-muted-foreground"
        >
          <span aria-hidden="true" className="size-1.5 rounded-full bg-primary" />
          {t("chip")}
        </Badge>
        <h1 className="mx-auto mt-6 max-w-[16ch] font-display text-[44px] leading-[46px] font-semibold tracking-[-0.045em] text-balance sm:max-w-none sm:text-[56px] sm:leading-[58px] lg:text-[88px] lg:leading-[88px]">
          {t("title1")}
          <br />
          {t.rich("title2", {
            dino: (chunks) => (
              <>
                <span className="mr-[0.02em] ml-[0.08em] inline-flex size-[0.9em] items-center justify-center rounded-[0.22em] border bg-card align-[-0.12em]">
                  <DinoMark blink className="size-[0.72em]" />
                </span>
                <span className="text-primary">{chunks}</span>
              </>
            ),
          })}
        </h1>
        <p className="mx-auto mt-6 max-w-[620px] text-lg leading-7 text-muted-foreground md:text-xl md:leading-8">
          {t("subtitle")}
        </p>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <Button asChild size="cta" className="shadow-glow">
            <Link prefetch={false} href={accountHref(locale, "/signup")}>
              {t("start")}
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild variant="outline" size="cta">
            <Link prefetch={false} href={accountHref(locale, "/login")}>
              {t("logIn")}
            </Link>
          </Button>
        </div>
        <p className="mt-6 text-sm text-muted-foreground">{t("networks")}</p>
        <div className="mt-12">
          <HeroDemo />
        </div>
      </Container>
    </section>
  );
}

const STEPS = [
  { n: "01", title: "how1Title", text: "how1Text", icon: Plug },
  { n: "02", title: "how2Title", text: "how2Text", icon: MessageSquare },
  { n: "03", title: "how3Title", text: "how3Text", icon: Sparkles },
] as const;

export function HowItWorks() {
  const t = useTranslations("studio.landing");
  return (
    <section id="how-it-works" className="scroll-mt-24 py-16 md:py-24">
      <Container>
        <Reveal>
          <SectionHeading eyebrow={t("howEyebrow")} title={t("howTitle")} />
        </Reveal>
        <ol className="mt-12 grid gap-4 md:grid-cols-3">
          {STEPS.map((s) => (
            <li key={s.n}>
              <Reveal className="h-full rounded-2xl border bg-card p-6">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-muted-foreground">{s.n}</span>
                  <s.icon aria-hidden="true" className="size-5 text-primary" />
                </div>
                <h3 className="mt-4 font-display text-xl font-semibold">{t(s.title)}</h3>
                <p className="mt-2 leading-7 text-muted-foreground">{t(s.text)}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}

const PLACES = [
  { title: "place1Title", text: "place1Text", icon: SquareKanban },
  { title: "place2Title", text: "place2Text", icon: CalendarDays },
  { title: "place3Title", text: "place3Text", icon: FileText },
] as const;

export function Places() {
  const t = useTranslations("studio.landing");
  return (
    <section id="features" className="scroll-mt-24 py-16 md:py-24">
      <Container>
        <Reveal>
          <SectionHeading eyebrow={t("placeEyebrow")} title={t("placeTitle")} />
        </Reveal>
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {PLACES.map((p) => (
            <Reveal key={p.title} className="rounded-2xl border bg-card p-6">
              <p.icon aria-hidden="true" className="size-6 text-primary" />
              <h3 className="mt-4 font-display text-xl font-semibold">{t(p.title)}</h3>
              <p className="mt-2 leading-7 text-muted-foreground">{t(p.text)}</p>
            </Reveal>
          ))}
        </div>
      </Container>
    </section>
  );
}

const FAQ_KEYS = ["faq1", "faq2", "faq3", "faq4"] as const;

export function Faq() {
  const t = useTranslations("studio.landing");
  return (
    <section id="faq" className="scroll-mt-24 py-16 md:py-24">
      <Container className="grid gap-12 lg:grid-cols-[1fr_1.4fr]">
        <Reveal>
          <SectionHeading eyebrow={t("faqEyebrow")} title={t("faqTitle")} />
        </Reveal>
        <Reveal>
          <Accordion type="single" collapsible>
            {FAQ_KEYS.map((k) => (
              <AccordionItem key={k} value={k} className="border-b">
                <AccordionTrigger className="py-5 text-left text-lg font-medium hover:no-underline aria-expanded:no-underline">
                  {t(`${k}q`)}
                </AccordionTrigger>
                <AccordionContent className="pb-5 leading-7 text-muted-foreground">
                  {t(`${k}a`)}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </Reveal>
      </Container>
    </section>
  );
}

export function FinalCta() {
  const t = useTranslations("studio.landing");
  const locale = useLocale();
  return (
    <section id="join" className="scroll-mt-24 py-16 md:py-24">
      <Container>
        <Reveal>
          <div className="relative overflow-hidden rounded-3xl border bg-card px-6 py-16 text-center md:py-24">
            <div className="relative">
              <DinoMascot pose="hero" sizes="160px" className="mx-auto w-40" />
              <h2 className="mx-auto mt-6 max-w-[18ch] font-display text-[40px] leading-[44px] font-semibold tracking-[-0.04em] md:text-[56px] md:leading-[60px]">
                {t("ctaTitle")}
              </h2>
              <Button asChild size="cta" className="mt-10 shadow-glow">
                <Link prefetch={false} href={accountHref(locale, "/signup")}>
                  {t("start")}
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
