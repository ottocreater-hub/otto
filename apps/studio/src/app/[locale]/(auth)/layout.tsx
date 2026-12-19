import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LanguageMenu } from "@/components/app/language-menu";
import { DinoMascot } from "@/components/brand/dino-mascot";
import { resolveLocale } from "@/i18n/server";
import { Wordmark } from "@/components/wordmark";

export const metadata: Metadata = { robots: { index: false } };

export default async function AuthLayout({ children, params }: LayoutProps<"/[locale]">) {
  await resolveLocale(params);
  return (
    <div className="grid min-h-svh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="flex flex-col px-5 py-5 md:px-8 md:py-6">
        <Wordmark />
        <main className="flex flex-1 flex-col justify-start py-10 pt-6 lg:justify-center lg:pt-10">
          <div className="mx-auto w-full max-w-[400px]">
            {children}
            <div className="mt-6 flex justify-center">
              <LanguageMenu variant="footer" />
            </div>
          </div>
        </main>
      </div>
      <BrandPanel />
    </div>
  );
}

/** Painel da marca: sempre escuro, só decorativo (aria-hidden, sem foco). */
async function BrandPanel() {
  const t = await getTranslations("auth.brand");
  return (
    <aside aria-hidden="true" className="dark hidden p-3 lg:block">
      <div className="relative flex h-full flex-col items-center justify-center overflow-hidden rounded-3xl border bg-background px-10 text-center text-foreground">
        <div className="pointer-events-none absolute top-[38%] left-1/2 size-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(139_92_246/0.22),transparent)] blur-2xl" />
        <DinoMascot pose="hero" className="relative w-64 xl:w-72" sizes="288px" priority />
        <p className="mt-8 max-w-[14ch] font-display text-4xl leading-[1.05] font-semibold tracking-[-0.04em] text-balance xl:text-5xl">
          {t("tagline")}
        </p>
        <p className="mt-5 flex flex-wrap justify-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <span>{t("point1")}</span>
          <span>·</span>
          <span>{t("point2")}</span>
          <span>·</span>
          <span>{t("point3")}</span>
        </p>
      </div>
    </aside>
  );
}
