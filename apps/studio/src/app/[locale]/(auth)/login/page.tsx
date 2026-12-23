import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Suspense } from "react";
import { AuthFooter, AuthHeading, authLinkClass } from "@/components/auth/auth-heading";
import { LinkErrorNotice } from "@/components/auth/link-error-notice";
import { LoginForm } from "@/components/auth/login-form";
import { pageTitle, resolveLocale } from "@/i18n/server";
import { safeNextPath } from "@/lib/auth/paths";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/login">): Promise<Metadata> {
  return { title: await pageTitle(params, "login") };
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
  return (
    <>
      <LinkErrorNotice searchParams={searchParams} />
      <LoginForm next={next} />
    </>
  );
}

export default async function LoginPage({ params, searchParams }: PageProps<"/[locale]/login">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "auth.login" });
  return (
    <>
      <AuthHeading title={t("title")} description={t("description")} />
      <Suspense fallback={<div className="h-64" aria-hidden />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
      <AuthFooter>
        {t.rich("footer", {
          link: (chunks) => (
            <Link prefetch={false} href="/signup" className={authLinkClass}>
              {chunks}
            </Link>
          ),
        })}
      </AuthFooter>
    </>
  );
}
