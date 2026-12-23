import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { AuthFooter, authLinkClass } from "@/components/auth/auth-heading";
import { SignUpForm } from "@/components/auth/signup-form";
import { pageTitle, resolveLocale } from "@/i18n/server";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/signup">): Promise<Metadata> {
  return { title: await pageTitle(params, "signup") };
}

export default async function SignUpPage({ params }: PageProps<"/[locale]/signup">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "auth.signup" });
  return (
    <SignUpForm
      footer={
        <AuthFooter>
          {t.rich("footer", {
            link: (chunks) => (
              <Link prefetch={false} href="/login" className={authLinkClass}>
                {chunks}
              </Link>
            ),
          })}
        </AuthFooter>
      }
    />
  );
}
