import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { LanguageMenu } from "@/components/app/language-menu";
import { Wordmark } from "@/components/wordmark";
import { accountHref, landingHref } from "@/i18n/links";

const linkClass = "text-sm text-muted-foreground transition-colors hover:text-foreground";

export function MarketingFooter() {
  const t = useTranslations("marketing.footer");
  const locale = useLocale();
  return (
    <footer className="mt-24 border-t py-10">
      <div className="mx-auto w-full max-w-[1200px] px-5 md:px-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Wordmark size="sm" href={landingHref(locale)} />
            <p className="text-sm text-muted-foreground">{t("tagline")}</p>
          </div>
          <nav aria-label={t("navLabel")} className="flex flex-wrap gap-x-6 gap-y-2">
            <Link href={landingHref(locale, "how-it-works")} className={linkClass}>
              {t("howItWorks")}
            </Link>
            <Link href={landingHref(locale, "faq")} className={linkClass}>
              {t("faq")}
            </Link>
            <Link prefetch={false} href={accountHref(locale, "/login")} className={linkClass}>
              {t("logIn")}
            </Link>
          </nav>
        </div>
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">{t("copyright")}</p>
          <LanguageMenu variant="footer" dark />
        </div>
      </div>
    </footer>
  );
}
