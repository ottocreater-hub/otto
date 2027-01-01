import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LanguageMenu } from "@/components/app/language-menu";
import { OttoMascot } from "@/components/brand/otto-mascot";
import { resolveLocale } from "@/i18n/server";
import { Wordmark } from "@/components/wordmark";

export const metadata: Metadata = { robots: { index: false } };

export default async function AuthLayout({ children, params }: LayoutProps<"/[locale]">) {
  await resolveLocale(params);
  return (
    <div className="grid min-h-svh lg:grid-cols-2 desktop:relative desktop:h-svh desktop:min-h-0 desktop:grid-cols-1 desktop:overflow-hidden">
      <div className="flex flex-col px-5 py-5 md:px-8 md:py-6 desktop:min-h-0 desktop:pt-(--strip) desktop:pb-0">
        <Wordmark className="max-md:min-h-11 max-md:self-start desktop:hidden" />
        {/* No aplicativo: uma coluna centrada, e só ela rola. */}
        <main className="flex flex-1 flex-col justify-start py-10 pt-6 lg:justify-center lg:pt-10 desktop:relative desktop:min-h-0 desktop:justify-center-safe desktop:overflow-y-auto desktop:py-6">
          <div className="mx-auto w-full max-w-[360px]">
            {children}
            <div className="mt-6 flex justify-center desktop:hidden">
              <LanguageMenu variant="footer" />
            </div>
          </div>
        </main>
      </div>
      <BrandPanel />
    </div>
  );
}

/** Painel da marca: só decorativo (aria-hidden, sem foco). Segue o tema da pessoa. */
async function BrandPanel() {
  const t = await getTranslations("auth.brand");
  return (
    <aside aria-hidden="true" className="hidden p-3 lg:block desktop:hidden">
      <div className="flex h-full flex-col items-center justify-center rounded-[20px] bg-accent px-10 py-12 text-center">
        <OttoMascot pose="hero" className="w-80" sizes="320px" priority />
        <p className="mt-6 max-w-[14ch] text-[40px] leading-[46px] font-semibold tracking-[-0.022em] text-balance">
          {t("tagline")}
        </p>
      </div>
    </aside>
  );
}
