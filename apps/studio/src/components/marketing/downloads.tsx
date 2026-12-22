import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { AppleIcon, DownloadIcon, WindowsIcon, type Icon } from "@/components/icons";
import { CONTAINER, SECTION, TITLE } from "@/components/marketing/classes";
import { DownloadMenu } from "@/components/marketing/download-menu";
import { PlatformFlag } from "@/components/marketing/platform-flag";
import { Button } from "@/components/ui/button";
import { accountHref, landingHref } from "@/i18n/links";
import type { Locale } from "@/i18n/locales";
import { downloadUrl, getGithubInfo, type DownloadId } from "@/lib/landing/github";
import { cn } from "@/lib/utils";

const ROW = "flex flex-wrap items-center justify-center gap-3";

// Classes por sistema, escritas por inteiro para o Tailwind achar. Sem `data-os` (sem JavaScript)
// vale o que não depende dele.
const ONLY_MAC = "hidden [html[data-os=mac]_&]:flex";
const ONLY_WINDOWS = "hidden [html[data-os=windows]_&]:flex";
const NOT_ON_MAC = "[html[data-os=mac]_&]:hidden";
const NOT_ON_WINDOWS = "[html[data-os=windows]_&]:hidden";
const NOT_ON_OTHER = "[html[data-os=other]_&]:hidden";

const OPTIONS: Record<DownloadId, { icon: Icon; label: "macArm" | "macIntel" | "winOption" }> = {
  macArm: { icon: AppleIcon, label: "macArm" },
  macIntel: { icon: AppleIcon, label: "macIntel" },
  windows: { icon: WindowsIcon, label: "winOption" },
};

const APPLE_HELP: Record<Locale, string> = {
  "pt-BR": "https://support.apple.com/pt-br/102445",
  en: "https://support.apple.com/en-us/102445",
  es: "https://support.apple.com/es-es/102445",
};

/**
 * Os botões do topo. Sem versão publicada, os de sempre. Com ela, "Baixar para Mac" ou "para
 * Windows" conforme o sistema; celular, Linux e quem está sem JavaScript usam o navegador.
 */
export async function HeroActions() {
  const [{ files }, t, landing, locale] = await Promise.all([
    getGithubInfo(),
    getTranslations("studio.download"),
    getTranslations("studio.landing"),
    getLocale(),
  ]);
  const signup = accountHref(locale, "/signup");
  const howItWorks = landingHref(locale, "how-it-works");

  if (files.length === 0) {
    return (
      <div className={cn(ROW, "mt-8")}>
        <Button asChild size="cta">
          <Link prefetch={false} href={signup}>
            {landing("start")}
          </Link>
        </Button>
        <Button asChild variant="secondary" size="cta">
          <Link href={howItWorks}>{landing("seeHow")}</Link>
        </Button>
      </div>
    );
  }

  const hasMac = files.includes("macArm");
  const hasWindows = files.includes("windows");
  const primary = [
    hasMac && { id: "macArm" as const, label: t("mac"), only: ONLY_MAC, icon: AppleIcon },
    hasWindows && {
      id: "windows" as const,
      label: t("windows"),
      only: ONLY_WINDOWS,
      icon: WindowsIcon,
    },
  ].filter((item) => item !== false);

  return (
    <div className="mt-8">
      <PlatformFlag />
      {primary.map(({ id, label, only, icon: SystemIcon }) => (
        <div key={id} className={cn(ROW, only)}>
          <div className="relative flex items-center gap-1.5">
            <Button asChild size="cta">
              <a href={downloadUrl(id)}>
                <SystemIcon aria-hidden="true" />
                {label}
              </a>
            </Button>
            <DownloadMenu label={t("options")}>
              {files.map((file) => {
                const { icon: OptionIcon, label: optionLabel } = OPTIONS[file];
                return (
                  <li key={file}>
                    <a
                      href={downloadUrl(file)}
                      className="flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-[15px] font-medium outline-none hover:bg-muted focus-visible:bg-muted focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid"
                    >
                      <OptionIcon aria-hidden="true" className="size-4 shrink-0" />
                      {t(optionLabel)}
                    </a>
                  </li>
                );
              })}
            </DownloadMenu>
          </div>
          <Button asChild variant="secondary" size="cta">
            <Link prefetch={false} href={signup}>
              {t("browser")}
            </Link>
          </Button>
        </div>
      ))}

      <div className={cn(ROW, hasMac && NOT_ON_MAC, hasWindows && NOT_ON_WINDOWS)}>
        <Button asChild size="cta">
          <Link prefetch={false} href={signup}>
            {t("browser")}
          </Link>
        </Button>
        {/* Sem JavaScript não se sabe o sistema: a seção de downloads fica a um clique. */}
        <Button asChild variant="secondary" size="cta" className="[html[data-os]_&]:hidden">
          <a href="#download">{t("app")}</a>
        </Button>
        <Button
          asChild
          variant="secondary"
          size="cta"
          className="hidden [html[data-os]_&]:inline-flex"
        >
          <Link href={howItWorks}>{landing("seeHow")}</Link>
        </Button>
      </div>

      {primary.map(({ id, only }) => (
        <p
          key={id}
          className={cn(
            "mt-3 flex-wrap justify-center gap-x-2 text-sm text-muted-foreground",
            only,
          )}
        >
          <span>{t(id === "windows" ? "windowsHint" : "macHint")}</span>
          <a href="#download" className="text-link underline underline-offset-4">
            {t("how")}
          </a>
        </p>
      ))}
    </div>
  );
}

function SystemCard({
  icon: SystemIcon,
  title,
  files,
  labels,
  steps,
  note,
  warningTitle,
  warning,
  children,
}: {
  icon: Icon;
  title: string;
  files: DownloadId[];
  labels: string[];
  steps: string[];
  note?: string;
  warningTitle: string;
  warning: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col rounded-[20px] bg-muted p-6 md:p-8">
      <h3 className="flex items-center gap-2.5 text-xl font-semibold tracking-[-0.014em]">
        <SystemIcon aria-hidden="true" className="size-5" />
        {title}
      </h3>
      <div className={cn("mt-5 flex flex-wrap gap-3", NOT_ON_OTHER)}>
        {files.map((file, i) => (
          <Button
            key={file}
            asChild
            size="cta"
            variant={i === 0 ? "default" : "outline"}
            className={i === 0 ? undefined : "bg-background hover:bg-background/70"}
          >
            <a href={downloadUrl(file)}>
              <DownloadIcon aria-hidden="true" />
              {labels[i]}
            </a>
          </Button>
        ))}
      </div>
      {note ? (
        <p className={cn("mt-3 text-sm leading-6 text-muted-foreground", NOT_ON_OTHER)}>{note}</p>
      ) : null}
      <ol className="mt-5 list-decimal space-y-1.5 pl-5 leading-7">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <h4 className="mt-6 border-t pt-5 text-[15px] font-semibold">{warningTitle}</h4>
      <p className="mt-2 text-[15px] leading-6 text-muted-foreground">{warning}</p>
      {children}
    </div>
  );
}

/** "Leve o Otto para o seu computador". Só existe quando há o que baixar. */
export async function DownloadSection() {
  const [{ files }, t, locale] = await Promise.all([
    getGithubInfo(),
    getTranslations("studio.download"),
    getLocale(),
  ]);
  if (files.length === 0) return null;
  const mac = files.filter((file) => file !== "windows");
  const windows = files.filter((file) => file === "windows");

  return (
    <section id="download" className={SECTION}>
      <div className={CONTAINER}>
        <h2 className={cn(TITLE, "max-w-[20ch]")}>{t("title")}</h2>
        <p className="mt-4 max-w-[56ch] text-lg leading-7 text-muted-foreground">{t("lead")}</p>
        <div className="mt-4 hidden [html[data-os=other]_&]:block">
          <p className="max-w-[56ch] leading-7">{t("other")}</p>
          <Button asChild size="cta" className="mt-4">
            <Link prefetch={false} href={accountHref(locale, "/signup")}>
              {t("browser")}
            </Link>
          </Button>
        </div>
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          {mac.length > 0 ? (
            <SystemCard
              icon={AppleIcon}
              title={t("macTitle")}
              files={mac}
              labels={mac.map((file) => t(OPTIONS[file].label))}
              note={t("macWhich")}
              steps={[t("macStep1"), t("macStep2"), t("macStep3")]}
              warningTitle={t("macWarningTitle")}
              warning={t("macWarning")}
            >
              <a
                href={APPLE_HELP[locale]}
                rel="noreferrer"
                className="mt-3 inline-flex min-h-11 items-center self-start text-[15px] text-link underline underline-offset-4"
              >
                {t("appleLink")}
              </a>
            </SystemCard>
          ) : null}
          {windows.length > 0 ? (
            <SystemCard
              icon={WindowsIcon}
              title={t("windowsTitle")}
              files={windows}
              labels={[t("windows")]}
              steps={[t("winStep1"), t("winStep2"), t("winStep3")]}
              warningTitle={t("winWarningTitle")}
              warning={t("winWarning")}
            />
          ) : null}
        </div>
      </div>
    </section>
  );
}
