import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeftIcon } from "@/components/icons";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { LinkErrorNotice } from "@/components/auth/link-error-notice";
import { Button } from "@/components/ui/button";
import { pageTitle, resolveLocale } from "@/i18n/server";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/forgot-password">): Promise<Metadata> {
  return { title: await pageTitle(params, "forgotPassword") };
}

export default async function ForgotPasswordPage({
  params,
  searchParams,
}: PageProps<"/[locale]/forgot-password">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "auth.forgot" });
  return (
    <ForgotPasswordForm
      top={
        <Button asChild variant="ghost" size="sm" className="mb-6 -ml-2.5">
          <Link prefetch={false} href="/login">
            <ArrowLeftIcon aria-hidden="true" data-icon="inline-start" />
            {t("back")}
          </Link>
        </Button>
      }
      notice={
        <Suspense fallback={null}>
          <LinkErrorNotice searchParams={searchParams} />
        </Suspense>
      }
    />
  );
}
