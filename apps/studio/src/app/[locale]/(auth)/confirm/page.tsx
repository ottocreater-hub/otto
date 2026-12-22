import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Suspense } from "react";
import { AuthFooter, AuthHeading, authLinkClass } from "@/components/auth/auth-heading";
import { ConfirmLinkForm } from "@/components/auth/confirm-link-form";
import type { Locale } from "@/i18n/locales";
import { pageTitle, resolveLocale } from "@/i18n/server";
import { parseEmailLink } from "@/lib/auth/email-link";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/confirm">): Promise<Metadata> {
  return { title: await pageTitle(params, "confirmLink") };
}

/** Abrir o link do e-mail só mostra esta tela: nada é consumido e a sessão atual fica como está. */
async function ConfirmGate({
  locale,
  searchParams,
}: {
  locale: Locale;
  searchParams: PageProps<"/[locale]/confirm">["searchParams"];
}) {
  const query = await searchParams;
  const link = parseEmailLink(query.token_hash, query.type);
  const t = await getTranslations({ locale, namespace: "auth.confirmLink" });

  if (!link) {
    return (
      <>
        <AuthHeading title={t("brokenTitle")} description={t("brokenDescription")} />
        <AuthFooter>
          <Link prefetch={false} href="/forgot-password" className={authLinkClass}>
            {t("requestNew")}
          </Link>
        </AuthFooter>
      </>
    );
  }

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return (
    <>
      <AuthHeading title={t(`${link.type}Title`)} description={t(`${link.type}Description`)} />
      <ConfirmLinkForm link={link} signedInAs={data.user ? (data.user.email ?? "") : null} />
    </>
  );
}

export default async function ConfirmPage({
  params,
  searchParams,
}: PageProps<"/[locale]/confirm">) {
  const locale = await resolveLocale(params);
  return (
    <Suspense fallback={<div className="h-56" aria-hidden />}>
      <ConfirmGate locale={locale} searchParams={searchParams} />
    </Suspense>
  );
}
