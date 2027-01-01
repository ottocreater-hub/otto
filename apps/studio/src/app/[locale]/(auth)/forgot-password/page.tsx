import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowLeftIcon } from "@/components/icons";
import { getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { AuthHeading } from "@/components/auth/auth-heading";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { LinkErrorNotice } from "@/components/auth/link-error-notice";
import { Button } from "@/components/ui/button";
import { pageTitle, resolveLocale } from "@/i18n/server";
import { isEmailDeliveryOn } from "@/lib/auth/email-delivery";
import { enabledSocialProviders } from "@/lib/auth/social";
import type { Locale } from "@/i18n/locales";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/forgot-password">): Promise<Metadata> {
  return { title: await pageTitle(params, "forgotPassword") };
}

/** Sem envio de e-mail não há formulário: ele prometeria um link que nunca chega. */
async function ForgotContent({
  locale,
  top,
  searchParams,
}: {
  locale: Locale;
  top: ReactNode;
  searchParams: PageProps<"/[locale]/forgot-password">["searchParams"];
}) {
  await connection();
  const [canSend, providers] = await Promise.all([isEmailDeliveryOn(), enabledSocialProviders()]);
  const tSocial = await getTranslations({ locale, namespace: "auth.social" });
  // Quem entra com o Google não precisa de senha, com ou sem envio de e-mail.
  const socialNote =
    providers.length > 0 ? (
      <p className="mt-6 text-center text-[13px] text-muted-foreground">{tSocial("forgotNote")}</p>
    ) : null;
  if (!canSend) {
    const t = await getTranslations({ locale, namespace: "auth.forgot" });
    const tMessage = await getTranslations({ locale, namespace: "forms.message" });
    return (
      <>
        {top}
        <AuthHeading title={t("title")} description={tMessage("reset_unavailable")} />
        {socialNote}
      </>
    );
  }
  return (
    <>
      <ForgotPasswordForm
        top={top}
        notice={
          <Suspense fallback={null}>
            <LinkErrorNotice searchParams={searchParams} />
          </Suspense>
        }
      />
      {socialNote}
    </>
  );
}

export default async function ForgotPasswordPage({
  params,
  searchParams,
}: PageProps<"/[locale]/forgot-password">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "auth.forgot" });
  const top = (
    <Button asChild variant="ghost" size="sm" className="mb-6 -ml-2.5">
      <Link prefetch={false} href="/login">
        <ArrowLeftIcon aria-hidden="true" data-icon="inline-start" />
        {t("back")}
      </Link>
    </Button>
  );
  return (
    <Suspense fallback={<div className="min-h-80">{top}</div>}>
      <ForgotContent locale={locale} top={top} searchParams={searchParams} />
    </Suspense>
  );
}
