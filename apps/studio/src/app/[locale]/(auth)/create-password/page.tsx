import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthHeading } from "@/components/auth/auth-heading";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import type { Locale } from "@/i18n/locales";
import { pageTitle, resolveLocale } from "@/i18n/server";
import { parseAccountAccess, SESSION_GONE_CODE } from "@/lib/auth/access";
import { DEFAULT_AFTER_LOGIN, SESSION_EXPIRED_PATH } from "@/lib/auth/paths";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/create-password">): Promise<Metadata> {
  return { title: await pageTitle(params, "createPassword") };
}

/** Só para quem ainda não tem senha; quem responde é o banco (`account_access`), não as identidades do login. */
async function CreatePasswordGate({ locale }: { locale: Locale }) {
  const supabase = await createClient();
  const [{ data }, account] = await Promise.all([
    supabase.auth.getUser(),
    supabase.rpc("account_access"),
  ]);
  if (!data.user || account.error?.code === SESSION_GONE_CODE) redirect(SESSION_EXPIRED_PATH);
  if (parseAccountAccess(account.data)?.hasPassword) redirect(DEFAULT_AFTER_LOGIN);

  const t = await getTranslations({ locale, namespace: "auth.reset" });
  const tCreate = await getTranslations({ locale, namespace: "auth.createPassword" });
  return (
    <>
      <p className="mb-5 text-sm font-medium wrap-anywhere">
        {t("account", { email: data.user.email ?? "" })}
      </p>
      <ResetPasswordForm account={data.user.id} create />
      <p className="mt-4 text-center text-sm">
        <Link
          prefetch={false}
          href={DEFAULT_AFTER_LOGIN}
          className="inline-flex min-h-11 items-center text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          {tCreate("back")}
        </Link>
      </p>
    </>
  );
}

export default async function CreatePasswordPage({
  params,
}: PageProps<"/[locale]/create-password">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "auth.createPassword" });
  return (
    <>
      <AuthHeading title={t("title")} description={t("description")} />
      <Suspense fallback={<div className="h-72" aria-hidden />}>
        <CreatePasswordGate locale={locale} />
      </Suspense>
    </>
  );
}
