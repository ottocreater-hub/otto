import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthHeading } from "@/components/auth/auth-heading";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import type { Locale } from "@/i18n/locales";
import { pageTitle, resolveLocale } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/reset-password">): Promise<Metadata> {
  return { title: await pageTitle(params, "resetPassword") };
}

/** Só chega aqui quem abriu o link do e-mail (o /auth/callback criou a sessão de recuperação). */
async function ResetPasswordGate({ locale }: { locale: Locale }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/forgot-password?error=link_expired");
  const t = await getTranslations({ locale, namespace: "auth.reset" });
  return (
    <>
      <p className="mb-5 text-sm font-medium break-all">
        {t("account", { email: data.user.email ?? "" })}
      </p>
      <ResetPasswordForm account={data.user.id} />
    </>
  );
}

export default async function ResetPasswordPage({ params }: PageProps<"/[locale]/reset-password">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "auth.reset" });
  return (
    <>
      <AuthHeading title={t("title")} description={t("description")} />
      <Suspense fallback={<div className="h-56" aria-hidden />}>
        <ResetPasswordGate locale={locale} />
      </Suspense>
    </>
  );
}
