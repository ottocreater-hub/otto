import { redirect } from "next/navigation";
import { Suspense } from "react";
import { TodayView } from "@/components/studio/today-view";
import { FRAME_COLUMN, FRAME_MAIN, ScreenFallback } from "@/components/studio/frame";
import type { Metadata } from "next";
import { pageTitle, resolveLocale } from "@/i18n/server";
import { cn } from "@/lib/utils";
import { needsWelcome } from "@/lib/onboarding/server";

/** Conta nova (sem cartões e sem boas-vindas) passa por elas antes. Só aqui: links diretos não são desviados. */
async function Content() {
  if (await needsWelcome()) redirect("/welcome");
  return (
    <main className={cn("flex-1 pb-36 md:pb-12", FRAME_MAIN)}>
      <div className={cn("mx-auto w-full max-w-[768px] px-5 pt-4 md:px-6 md:pt-14", FRAME_COLUMN)}>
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
    <Suspense fallback={<ScreenFallback />}>
      <Content />
    </Suspense>
  );
}
