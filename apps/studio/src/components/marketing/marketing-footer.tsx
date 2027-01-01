import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { LanguageMenu } from "@/components/app/language-menu";
import { Wordmark } from "@/components/wordmark";
import { accountHref, landingHref, privacyHref } from "@/i18n/links";

const linkClass =
  "inline-flex min-h-11 min-w-11 items-center text-sm text-muted-foreground transition-colors hover:text-foreground md:min-h-0 md:min-w-0";
/** Link dentro de frase: a área de toque cresce sem mexer no texto. */
const creditClass =
  "relative underline max-md:after:absolute max-md:after:-inset-x-2 max-md:after:-inset-y-4";

const SOLAR_URL = "https://www.figma.com/community/file/1166831539721848736";
const LICENSE_URL = "https://creativecommons.org/licenses/by/4.0/";

export function MarketingFooter() {
  const t = useTranslations("marketing.footer");
  const locale = useLocale();
  return (
    <footer className="mt-10 border-t py-10">
      <div className="mx-auto w-full max-w-[1160px] px-5">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Wordmark size="sm" className="min-h-11 md:min-h-0" />
            <p className="text-sm text-muted-foreground">{t("tagline")}</p>
          </div>
          <nav aria-label={t("navLabel")} className="flex flex-wrap gap-x-6 gap-y-2">
            <Link href={landingHref(locale, "how-it-works")} className={linkClass}>
              {t("howItWorks")}
            </Link>
            <Link href={landingHref(locale, "faq")} className={linkClass}>
              {t("faq")}
            </Link>
            <a href={accountHref(locale, "/login")} className={linkClass}>
              {t("logIn")}
            </a>
            <a href={privacyHref(locale)} className={linkClass}>
              {t("privacy")}
            </a>
          </nav>
        </div>
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 text-xs text-muted-foreground">
            <p>{t("copyright")}</p>
            <p>
              {t.rich("iconCredit", {
                link: (chunks) => (
                  <a href={SOLAR_URL} rel="noreferrer" className={creditClass}>
                    {chunks}
                  </a>
                ),
                license: (chunks) => (
                  <a href={LICENSE_URL} rel="noreferrer" className={creditClass}>
                    {chunks}
                  </a>
                ),
              })}
            </p>
          </div>
          <LanguageMenu variant="footer" />
        </div>
      </div>
    </footer>
  );
}
