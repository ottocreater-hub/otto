import { useLocale, useTranslations } from "next-intl";
import { MenuIcon } from "@/components/icons";
import Link from "next/link";
import { Suspense } from "react";
import { LanguageMenu } from "@/components/app/language-menu";
import { GithubLink } from "@/components/marketing/github-link";
import { HeaderShell } from "@/components/marketing/header-shell";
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

/** O menu do celular sem JavaScript: o mesmo botão, abrindo a lista com `<details>` do próprio navegador. */
function MenuWithoutScript({ signedIn }: { signedIn: boolean }) {
  const t = useTranslations("marketing.nav");
  const locale = useLocale();
  const item = "flex h-12 items-center text-lg font-medium";
  return (
    <details>
      <summary
        aria-label={t("openMenu")}
        className="flex size-11 cursor-pointer list-none items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden"
      >
        <MenuIcon aria-hidden="true" className="size-4" />
      </summary>
      <nav
        aria-label={t("mainLabel")}
        className="absolute inset-x-0 top-full flex flex-col rounded-b-[20px] border-b bg-background px-5 py-3 shadow-float"
      >
        {NAV_LINKS.map((link) => (
          <a key={link.hash} href={landingHref(locale, link.hash)} className={item}>
            {t(link.labelKey)}
          </a>
        ))}
        <a href={accountHref(locale, signedIn ? "/board" : "/signup")} className={item}>
          {signedIn ? t("openDashboard") : t("signUp")}
        </a>
      </nav>
    </details>
  );
}

/** Botões da direita (desktop) e "Log in" + menu (mobile). */
function NavActions({ signedIn }: { signedIn: boolean }) {
  const t = useTranslations("marketing.nav");
  const locale = useLocale();
  return (
    <>
      <div className="hidden items-center gap-1 md:flex">
        <LanguageMenu variant="nav" />
        {signedIn ? (
          <Button asChild size="lg" className="rounded-full px-4">
            <a href={accountHref(locale, "/board")}>{t("openDashboard")}</a>
          </Button>
        ) : (
          <>
            <Button asChild variant="ghost" size="lg" className="rounded-full">
              <a href={accountHref(locale, "/login")}>{t("logIn")}</a>
            </Button>
            <Button asChild size="lg" className="rounded-full px-4">
              <a href={accountHref(locale, "/signup")}>{t("signUp")}</a>
            </Button>
          </>
        )}
      </div>
      <div className="flex items-center gap-1 md:hidden">
        {signedIn ? null : (
          <Button
            asChild
            variant="ghost"
            size="lg"
            className="rounded-full max-md:min-w-11 max-[399px]:px-2"
          >
            <a href={accountHref(locale, "/login")}>{t("logIn")}</a>
          </Button>
        )}
        <span data-needs-js="">
          <MobileMenu signedIn={signedIn} />
        </span>
        <noscript>
          <MenuWithoutScript signedIn={signedIn} />
        </noscript>
      </div>
    </>
  );
}

async function SessionActions() {
  return <NavActions signedIn={await hasSession()} />;
}

/** Cabeçalho na largura toda: logo, seções, idioma e conta. */
export function MarketingNav() {
  const t = useTranslations("marketing.nav");
  const locale = useLocale();
  return (
    <HeaderShell>
      {/* Sem JavaScript os botões que dependem dele somem (ver `data-needs-js`). */}
      <noscript>
        <style>{"[data-needs-js]{display:none!important}"}</style>
      </noscript>
      {/* No aplicativo do Mac os três botões da janela ficam à esquerda; em janela larga o logo já está longe deles. */}
      <div className="mx-auto flex h-full max-w-[1160px] items-center justify-between gap-2 px-5 desktop:pl-[max(20px,calc(var(--win-left)-max(0px,(100vw-1160px)/2)))]">
        <div className="flex items-center gap-1 md:gap-2">
          <Wordmark className="min-h-11" />
          <GithubLink />
        </div>
        <nav aria-label={t("mainLabel")} className="hidden gap-1 md:flex">
          {NAV_LINKS.map((link) => (
            <Button
              key={link.hash}
              asChild
              variant="ghost"
              size="lg"
              className="rounded-full text-muted-foreground hover:text-foreground md:max-lg:px-2"
            >
              <Link href={landingHref(locale, link.hash)}>{t(link.labelKey)}</Link>
            </Button>
          ))}
        </nav>
        <Suspense fallback={<NavActions signedIn={false} />}>
          <SessionActions />
        </Suspense>
      </div>
    </HeaderShell>
  );
}
