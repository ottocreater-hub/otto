import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { WelcomeForm } from "@/components/onboarding/welcome-form";
import { Wordmark } from "@/components/wordmark";
import { resolveLocale } from "@/i18n/server";
import { DEFAULT_AFTER_LOGIN, SESSION_EXPIRED_PATH } from "@/lib/auth/paths";
import { needsWelcome } from "@/lib/onboarding/server";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/welcome">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "studio.onboarding.welcome" });
  return { title: t("pageTitle"), robots: { index: false } };
}

/** Só para conta nova: quem já concluiu ou já tem cartões vai direto para o app. */
async function Gate() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect(SESSION_EXPIRED_PATH);
  if (!(await needsWelcome())) redirect(DEFAULT_AFTER_LOGIN);
  return <WelcomeForm account={data.user.id} />;
}

export default async function WelcomePage({ params }: PageProps<"/[locale]/welcome">) {
  await resolveLocale(params);
  return (
    <div className="relative flex min-h-svh flex-col px-5 py-5 md:px-8 md:py-6 desktop:h-svh desktop:min-h-0 desktop:overflow-hidden desktop:py-0">
      {/* No aplicativo a marca fica na faixa da janela, sem link. */}
      <header className="desktop:flex desktop:h-(--strip) desktop:shrink-0 desktop:items-center desktop:pl-[max(0px,calc(var(--win-left)-20px))]">
        <Wordmark className="desktop:hidden" />
        <Wordmark linked={false} className="hidden desktop:inline-flex" />
      </header>
      <main className="mx-auto flex w-full max-w-[480px] flex-1 flex-col justify-center py-10 desktop:min-h-0 desktop:justify-center-safe desktop:overflow-y-auto desktop:py-6">
        <Suspense fallback={<div className="min-h-96" aria-busy="true" />}>
          <Gate />
        </Suspense>
      </main>
    </div>
  );
}
