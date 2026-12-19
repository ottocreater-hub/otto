import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { DinoMascot } from "@/components/brand/dino-mascot";
import { WaitlistForm } from "@/components/waitlist/waitlist-form";
import { resolveLocale } from "@/i18n/server";
import { localizedMetadata } from "@/i18n/seo";
import { accountHref } from "@/i18n/links";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/waitlist">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "waitlist" });
  return localizedMetadata(locale, {
    path: "/waitlist",
    title: t("metaTitle"),
    description: t("description"),
  });
}

const linkClass =
  "font-medium text-foreground underline-offset-4 hover:underline focus-visible:underline";

export default async function WaitlistPage({ params }: PageProps<"/[locale]/waitlist">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "waitlist" });
  return (
    <main className="mx-auto w-full max-w-[440px] px-5 pt-40 pb-24 text-center">
      <DinoMascot pose="hero" priority sizes="112px" className="mx-auto size-28" />
      <h1 className="mt-6 font-display text-4xl font-semibold tracking-[-0.03em]">{t("title")}</h1>
      <p className="mt-3 text-muted-foreground">{t("description")}</p>
      <WaitlistForm variant="stacked" note="privacy" className="mt-8" />
      <div className="mt-8 flex flex-col gap-2 text-sm text-muted-foreground">
        <p>
          {t.rich("invite", {
            link: (chunks) => (
              <Link prefetch={false} href={accountHref(locale, "/signup")} className={linkClass}>
                {chunks}
              </Link>
            ),
          })}
        </p>
        <p>
          {t.rich("haveAccount", {
            link: (chunks) => (
              <Link prefetch={false} href={accountHref(locale, "/login")} className={linkClass}>
                {chunks}
              </Link>
            ),
          })}
        </p>
      </div>
    </main>
  );
}
