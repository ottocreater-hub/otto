import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { DinoMark } from "@/components/brand/dino-mark";
import { DinoMascot } from "@/components/brand/dino-mascot";
import {
  BoardDuotoneIcon,
  CalendarDuotoneIcon,
  ChevronDownIcon,
  DocumentDuotoneIcon,
  PlugDuotoneIcon,
  SunDuotoneIcon,
  type Icon,
} from "@/components/icons";
import { CONTAINER, SECTION, TITLE } from "@/components/marketing/classes";
import { HeroActions } from "@/components/marketing/downloads";
import { PreviewDemo } from "@/components/marketing/preview-demo";
import { StagePoses } from "@/components/marketing/stage-poses";
import { PlatformIcon } from "@/components/studio/platform-icon";
import { Button } from "@/components/ui/button";
import { accountHref } from "@/i18n/links";
import { weekDays } from "@/lib/cards/calendar";
import { PLATFORMS, type CardStatus, type Platform } from "@/lib/cards/model";
import { STAGE_STYLE } from "@/lib/ui/studio-labels";
import { cn } from "@/lib/utils";

function StartButton() {
  const t = useTranslations("studio.landing");
  const locale = useLocale();
  return (
    <Button asChild size="cta">
      <Link prefetch={false} href={accountHref(locale, "/signup")}>
        {t("start")}
      </Link>
    </Button>
  );
}

export function Hero() {
  const t = useTranslations("studio.landing");
  return (
    <section id="top" className="pt-12 pb-10 text-center md:pt-20 md:pb-16">
      {/* Sem JavaScript os controles da prévia e das etapas não fariam nada: somem. */}
      <noscript>
        <style>{"[data-needs-js]{display:none!important}"}</style>
      </noscript>
      <div className={CONTAINER}>
        <p className="text-[15px] font-medium text-muted-foreground">{t("chip")}</p>
        <h1 className="mt-4 text-[44px] leading-[48px] font-semibold tracking-[-0.04em] md:text-[72px] md:leading-[76px]">
          {t("title1")}
          <br />
          {t.rich("title2", {
            dino: (chunks) => (
              <span className="whitespace-nowrap">
                <DinoMark className="mr-[0.08em] inline size-[0.92em] align-[-0.14em]" />
                {chunks}
              </span>
            ),
          })}
        </h1>
        <p className="mx-auto mt-6 max-w-[600px] text-lg leading-[27px] tracking-[-0.012em] text-muted-foreground md:text-[21px] md:leading-[30px]">
          {t("subtitle")}
        </p>
        <HeroActions />
        <div role="img" aria-label={t("networks")} className="mt-8 flex justify-center gap-5">
          {PLATFORMS.map((platform) => (
            <PlatformIcon key={platform} platform={platform} className="size-5" />
          ))}
        </div>
        <div className="mt-10 md:mt-14">
          <PreviewDemo />
        </div>
      </div>
    </section>
  );
}

export function Arms() {
  return (
    <section className={SECTION}>
      <div className={CONTAINER}>
        <StagePoses />
      </div>
    </section>
  );
}

const STEPS = [
  { n: "1", title: "how1Title", text: "how1Text" },
  { n: "2", title: "how2Title", text: "how2Text" },
  { n: "3", title: "how3Title", text: "how3Text" },
] as const;

export function HowItWorks() {
  const t = useTranslations("studio.landing");
  return (
    <section id="how-it-works" className={SECTION}>
      <div className={CONTAINER}>
        <h2 className={cn(TITLE, "max-w-[18ch]")}>{t("howTitle")}</h2>
        <ol className="mt-10 grid gap-10 md:grid-cols-3">
          {STEPS.map((step) => (
            <li key={step.n}>
              <span
                aria-hidden="true"
                className="text-sm font-semibold text-muted-foreground tabular-nums"
              >
                {step.n}
              </span>
              <h3 className="mt-3 text-xl font-semibold tracking-[-0.014em]">{t(step.title)}</h3>
              <p className="mt-2 leading-7 text-muted-foreground">{t(step.text)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const MINI: { status: CardStatus; key: "demo1" | "demo2" | "demo6"; platform: Platform }[] = [
  { status: "idea", key: "demo1", platform: "tiktok" },
  { status: "recording", key: "demo2", platform: "tiktok" },
  { status: "published", key: "demo6", platform: "linkedin" },
];

/** Pedaço do quadro, em HTML. Ilustração: o texto ao lado já diz o que é. */
function BoardPiece() {
  const t = useTranslations("studio");
  return (
    <div aria-hidden="true" className="mt-6 grid grid-cols-3 gap-2">
      {MINI.map((item) => (
        <div key={item.key} className="flex min-w-0 flex-col">
          <p className="flex items-center gap-1.5 text-xs font-semibold">
            <span className={cn("size-2 shrink-0 rounded-full", STAGE_STYLE[item.status].dot)} />
            <span className="truncate">{t(`stage.${item.status}`)}</span>
          </p>
          <div className="mt-2 flex-1 rounded-[12px] bg-card p-2.5">
            <p className="line-clamp-3 text-xs leading-4 font-medium">{t(`landing.${item.key}`)}</p>
            <PlatformIcon platform={item.platform} className="mt-2 size-3" />
          </div>
        </div>
      ))}
    </div>
  );
}

const WEEK_MARKS: (Platform | null)[] = [
  "tiktok",
  null,
  "youtube",
  "instagram",
  "x",
  null,
  "youtube",
];

/** Uma semana do calendário, em HTML. */
function WeekPiece() {
  const locale = useLocale();
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "narrow", timeZone: "UTC" });
  return (
    <div aria-hidden="true" className="mt-6 grid grid-cols-7 gap-1.5">
      {weekDays("2024-01-01").map((date, i) => {
        const platform = WEEK_MARKS[i];
        return (
          <div key={date} className="min-w-0 text-center">
            <p className="text-xs text-muted-foreground uppercase">
              {weekday.format(new Date(`${date}T00:00:00Z`))}
            </p>
            <div className="mt-2 flex h-20 items-start justify-center rounded-[10px] bg-card pt-3">
              {platform ? <PlatformIcon platform={platform} className="size-4" /> : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Feature({
  icon: FeatureIcon,
  title,
  text,
  className,
  children,
}: {
  icon: Icon;
  title: string;
  text: string;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={cn("min-w-0 rounded-[20px] bg-muted p-6 md:p-8", className)}>
      <FeatureIcon aria-hidden="true" className="size-7 text-primary" />
      <h3 className="mt-4 text-xl font-semibold tracking-[-0.014em]">{title}</h3>
      <p className="mt-2 leading-7 text-muted-foreground">{text}</p>
      {children}
    </div>
  );
}

export function Features() {
  const t = useTranslations("studio.landing");
  return (
    <section id="features" className={SECTION}>
      <div className={CONTAINER}>
        <h2 className={cn(TITLE, "max-w-[18ch]")}>{t("placeTitle")}</h2>
        <div className="mt-10 grid gap-4 md:grid-cols-6">
          <Feature
            icon={BoardDuotoneIcon}
            title={t("place1Title")}
            text={t("place1Text")}
            className="md:col-span-3"
          >
            <BoardPiece />
          </Feature>
          <Feature
            icon={CalendarDuotoneIcon}
            title={t("place2Title")}
            text={t("place2Text")}
            className="md:col-span-3"
          >
            <WeekPiece />
          </Feature>
          <Feature
            icon={SunDuotoneIcon}
            title={t("place4Title")}
            text={t("place4Text")}
            className="md:col-span-2"
          />
          <Feature
            icon={DocumentDuotoneIcon}
            title={t("place3Title")}
            text={t("place3Text")}
            className="md:col-span-2"
          />
          <Feature
            icon={PlugDuotoneIcon}
            title={t("place5Title")}
            text={t("place5Text")}
            className="md:col-span-2"
          />
        </div>
      </div>
    </section>
  );
}

const FAQ_KEYS = ["faq1", "faq2", "faq3", "faq4", "faq5"] as const;

/** `<details>`: abre e fecha sem JavaScript. */
export function Faq() {
  const t = useTranslations("studio.landing");
  return (
    <section id="faq" className={SECTION}>
      <div className={cn(CONTAINER, "grid gap-8 lg:grid-cols-[1fr_1.4fr]")}>
        <h2 className={cn(TITLE, "max-w-[12ch]")}>{t("faqTitle")}</h2>
        <div className="divide-y border-y">
          {FAQ_KEYS.map((key) => (
            <details key={key} className="group">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-5 text-lg font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
                {t(`${key}q`)}
                <ChevronDownIcon
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
                />
              </summary>
              <p className="pb-5 leading-7 text-muted-foreground">{t(`${key}a`)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function FinalCta() {
  const t = useTranslations("studio.landing");
  return (
    <section className={SECTION}>
      <div className={CONTAINER}>
        <div className="rounded-[20px] bg-muted px-6 py-14 text-center md:py-20">
          <DinoMascot pose="hero" sizes="160px" className="mx-auto w-40" />
          <h2 className={cn(TITLE, "mx-auto mt-6 mb-8 max-w-[20ch]")}>{t("ctaTitle")}</h2>
          <StartButton />
        </div>
      </div>
    </section>
  );
}
