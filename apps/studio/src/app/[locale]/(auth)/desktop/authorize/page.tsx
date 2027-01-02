import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthHeading } from "@/components/auth/auth-heading";
import { DesktopAuthorize } from "@/components/auth/desktop-authorize";
import type { Locale } from "@/i18n/locales";
import { pageTitle, resolveLocale } from "@/i18n/server";
import { desktopAuthorizePath, parseDesktopRequest } from "@/lib/auth/desktop";
import { SESSION_EXPIRED_PATH } from "@/lib/auth/paths";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/desktop/authorize">): Promise<Metadata> {
  return { title: await pageTitle(params, "desktopAuthorize") };
}

/** Abrir esta página só mostra o botão: o código nasce do clique. */
async function AuthorizeGate({
  locale,
  searchParams,
}: {
  locale: Locale;
  searchParams: PageProps<"/[locale]/desktop/authorize">["searchParams"];
}) {
  const query = await searchParams;
  const request = parseDesktopRequest(query.state, query.code_challenge);
  const t = await getTranslations({ locale, namespace: "auth.desktop" });
  if (!request) {
    return <AuthHeading title={t("brokenTitle")} description={t("brokenDescription")} />;
  }

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    const next = encodeURIComponent(desktopAuthorizePath(request));
    redirect(`${SESSION_EXPIRED_PATH}?next=${next}`);
  }
  return (
    <>
      <AuthHeading title={t("title")} description={t("description")} />
      <DesktopAuthorize
        state={request.state}
        challenge={request.challenge}
        account={data.user.id}
        email={data.user.email ?? ""}
      />
    </>
  );
}

export default async function DesktopAuthorizePage({
  params,
  searchParams,
}: PageProps<"/[locale]/desktop/authorize">) {
  const locale = await resolveLocale(params);
  return (
    <Suspense fallback={<div className="h-56" aria-hidden />}>
      <AuthorizeGate locale={locale} searchParams={searchParams} />
    </Suspense>
  );
}
