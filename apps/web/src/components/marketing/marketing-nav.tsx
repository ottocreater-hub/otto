import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { Suspense } from "react";
import { LanguageMenu } from "@/components/app/language-menu";
import { MobileMenu } from "@/components/marketing/mobile-menu";
import { NAV_LINKS } from "@/components/marketing/nav-links";
import { Button } from "@/components/ui/button";
import { Wordmark } from "@/components/wordmark";
import { accountHref, landingHref } from "@/i18n/links";
import { createClient } from "@/lib/supabase/server";

/** Sessão ativa? Qualquer falha (ex.: Supabase fora do ar) cai no visual de visitante. */
async function hasSession(): Promise<boolean> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    return Boolean(data?.claims);
  } catch {
    return false;
  }
}

/** Botões da direita (desktop) e "Log in" + menu (mobile). */
function NavActions({ signedIn }: { signedIn: boolean }) {
  const t = useTranslations("marketing.nav");
  const locale = useLocale();
  return (
    <>
      <div className="hidden items-center gap-1 md:flex">
        <LanguageMenu variant="nav" dark />
        {signedIn ? (
          <Button asChild size="lg" className="rounded-full px-4">
            <Link prefetch={false} href={accountHref(locale, "/dashboard")}>
              {t("openDashboard")}
            </Link>
          </Button>
        ) : (
          <>
            <Button asChild variant="ghost" size="lg" className="rounded-full">
              <Link prefetch={false} href={accountHref(locale, "/login")}>
                {t("logIn")}
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="rounded-full px-4">
              <Link prefetch={false} href={accountHref(locale, "/signup")}>
                {t("signUp")}
              </Link>
            </Button>
          </>
        )}
      </div>
      <div className="flex items-center gap-1 md:hidden">
        {signedIn ? null : (
          <Button asChild variant="ghost" size="sm" className="rounded-full">
            <Link prefetch={false} href={accountHref(locale, "/login")}>
              {t("logIn")}
            </Link>
          </Button>
        )}
        <MobileMenu signedIn={signedIn} />
      </div>
    </>
  );
}

async function SessionActions() {
  return <NavActions signedIn={await hasSession()} />;
}

/** Nav em pílula, fixa no topo. */
export function MarketingNav() {
  const t = useTranslations("marketing.nav");
  const locale = useLocale();
  return (
    <header className="fixed inset-x-0 top-4 z-50 px-5">
      <div className="mx-auto flex h-14 max-w-[960px] items-center justify-between rounded-full border bg-background/70 pr-2 pl-5 backdrop-blur-xl supports-[backdrop-filter]:bg-background/55 max-md:max-w-none">
        <Wordmark size="sm" />
        <nav aria-label={t("mainLabel")} className="hidden gap-1 md:flex">
          {NAV_LINKS.map((link) => (
            <Button
              key={link.hash}
              asChild
              variant="ghost"
              size="sm"
              className="rounded-full text-muted-foreground hover:text-foreground"
            >
              <Link href={landingHref(locale, link.hash)}>{t(link.labelKey)}</Link>
            </Button>
          ))}
        </nav>
        <Suspense fallback={<NavActions signedIn={false} />}>
          <SessionActions />
        </Suspense>
      </div>
    </header>
  );
}
