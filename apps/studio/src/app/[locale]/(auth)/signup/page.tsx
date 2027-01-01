import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { AuthFooter, authLinkClass } from "@/components/auth/auth-heading";
import { PrivacyNote } from "@/components/auth/privacy-note";
import { SignUpForm } from "@/components/auth/signup-form";
import { SocialButtons } from "@/components/auth/social-buttons";
import type { Locale } from "@/i18n/locales";
import { pageTitle, resolveLocale } from "@/i18n/server";
import { isDesktopApp } from "@/lib/auth/desktop";
import { enabledSocialProviders } from "@/lib/auth/social";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/signup">): Promise<Metadata> {
  return { title: await pageTitle(params, "signup") };
}

/** Os botões dependem de quem pede (o aplicativo não os mostra) e do que o Supabase diz estar ligado. */
async function SignUpContent({ locale }: { locale: Locale }) {
  const desktop = isDesktopApp((await headers()).get("user-agent"));
  const providers = await enabledSocialProviders();
  const t = await getTranslations({ locale, namespace: "auth.signup" });
  return (
    <SignUpForm
      social={providers.length > 0}
      buttons={desktop ? null : <SocialButtons providers={providers} />}
      footer={
        <>
          <AuthFooter>
            {t.rich("footer", {
              link: (chunks) => (
                <Link prefetch={false} href="/login" className={authLinkClass}>
                  {chunks}
                </Link>
              ),
            })}
          </AuthFooter>
          <PrivacyNote />
        </>
      }
    />
  );
}

export default async function SignUpPage({ params }: PageProps<"/[locale]/signup">) {
  const locale = await resolveLocale(params);
  return (
    <Suspense fallback={<div className="min-h-96" aria-hidden />}>
      <SignUpContent locale={locale} />
    </Suspense>
  );
}
