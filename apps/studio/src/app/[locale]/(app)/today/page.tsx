import { redirect } from "next/navigation";
import { Suspense } from "react";
import { TodayView } from "@/components/studio/today-view";
import type { Metadata } from "next";
import { pageTitle, resolveLocale } from "@/i18n/server";
import { needsWelcome } from "@/lib/onboarding/server";

/** Conta nova (sem cartões e sem boas-vindas) passa por elas antes. Só aqui: links diretos não são desviados. */
async function Content() {
  if (await needsWelcome()) redirect("/welcome");
  return (
    <main className="flex-1 pb-36 md:pb-12">
      <div className="mx-auto w-full max-w-[768px] px-5 pt-4 md:px-6 md:pt-14">
        <TodayView />
      </div>
    </main>
  );
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/today">): Promise<Metadata> {
  return { title: await pageTitle(params, "today") };
}

export default async function TodayPage({ params }: PageProps<"/[locale]/today">) {
  await resolveLocale(params);
  return (
    <Suspense fallback={<main className="flex-1" aria-busy="true" />}>
      <Content />
    </Suspense>
  );
}
