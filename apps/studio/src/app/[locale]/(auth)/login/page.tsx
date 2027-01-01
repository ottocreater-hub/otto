import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { AuthFooter, AuthHeading, authLinkClass } from "@/components/auth/auth-heading";
import { DesktopEntry } from "@/components/auth/desktop-entry";
import { LoginForm } from "@/components/auth/login-form";
import { LoginNotice } from "@/components/auth/login-notice";
import { PrivacyNote } from "@/components/auth/privacy-note";
import { SocialButtons } from "@/components/auth/social-buttons";
import { Button } from "@/components/ui/button";
import { pageTitle, resolveLocale } from "@/i18n/server";
import { isDesktopApp } from "@/lib/auth/desktop";
import { isEmailDeliveryOn } from "@/lib/auth/email-delivery";
import { enabledSocialProviders } from "@/lib/auth/social";
import { desktopPlatform } from "@/lib/desktop/flag";
import { safeNextPath } from "@/lib/auth/paths";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/login">): Promise<Metadata> {
  return { title: await pageTitle(params, "login") };
}

/** `<a>` comum de propósito: o aplicativo intercepta esta navegação e abre o navegador do computador. */
async function BrowserSignIn({ hint }: { hint: boolean }) {
  const t = await getTranslations("auth.desktop");
  const tSocial = await getTranslations("auth.social");
  return (
    <div className="mb-5 flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Button asChild size="xl" className="w-full">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- não é página: o app intercepta */}
          <a href="/desktop/login">{t("loginButton")}</a>
        </Button>
        {hint ? (
          <p className="text-center text-[13px] text-muted-foreground">{tSocial("appHint")}</p>
        ) : null}
      </div>
      <p className="flex items-center gap-3 text-[13px] text-muted-foreground">
        <span aria-hidden className="h-px flex-1 bg-border" />
        {t("or")}
        <span aria-hidden className="h-px flex-1 bg-border" />
      </p>
    </div>
  );
}

async function LoginContent({
  searchParams,
}: {
  searchParams: PageProps<"/[locale]/login">["searchParams"];
}) {
  const params = await searchParams;
  const rawNext = typeof params.next === "string" ? params.next : undefined;
  // Só repassa `next` se for um caminho interno válido (anti open redirect).
  const next = rawNext ? safeNextPath(rawNext) : undefined;
  const [canRecover, providers] = await Promise.all([
    isEmailDeliveryOn(),
    enabledSocialProviders(),
  ]);
  // A janela do aplicativo nunca mostra botão de marca: com o Google ligado, diz que a escolha é no navegador.
  const social = providers.length > 0;
  // Só dentro do aplicativo (que acrescenta `OttoDesktop/<versão>` ao user agent).
  const userAgent = (await headers()).get("user-agent");
  const desktop = isDesktopApp(userAgent);
  // Mac e Windows (os mesmos que recebem `data-desktop`) têm a entrada própria do aplicativo.
  if (desktopPlatform(userAgent ?? "")) {
    return (
      <DesktopEntry
        next={next}
        canRecover={canRecover}
        social={social}
        notice={<LoginNotice searchParams={searchParams} />}
      />
    );
  }
  return (
    <>
      <LoginNotice searchParams={searchParams} />
      {desktop ? (
        <BrowserSignIn hint={social} />
      ) : (
        <SocialButtons providers={providers} next={next} />
      )}
      <LoginForm next={next} canRecover={canRecover} social={social} secondary={desktop} />
    </>
  );
}

export default async function LoginPage({ params, searchParams }: PageProps<"/[locale]/login">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "auth.login" });
  return (
    <>
      <AuthHeading title={t("title")} description={t("description")} className="desktop:hidden" />
      <Suspense fallback={<div className="h-64" aria-hidden />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
      <AuthFooter className="desktop:hidden">
        {t.rich("footer", {
          link: (chunks) => (
            <Link prefetch={false} href="/signup" className={authLinkClass}>
              {chunks}
            </Link>
          ),
        })}
      </AuthFooter>
      <PrivacyNote className="desktop:hidden" />
    </>
  );
}
