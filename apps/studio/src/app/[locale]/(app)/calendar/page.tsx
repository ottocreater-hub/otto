import { Suspense } from "react";
import { CalendarView } from "@/components/studio/calendar-view";
import { ContentsHeader } from "@/components/studio/contents-header";
import type { Metadata } from "next";
import { pageTitle, resolveLocale } from "@/i18n/server";

function Content() {
  return (
    <main className="flex-1 pb-24 md:pb-12">
      <ContentsHeader />
      <div className="mx-auto w-full max-w-[1400px] px-6 pt-6 md:px-8">
        <CalendarView />
      </div>
    </main>
  );
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/calendar">): Promise<Metadata> {
  return { title: await pageTitle(params, "calendar") };
}

export default async function CalendarPage({ params }: PageProps<"/[locale]/calendar">) {
  await resolveLocale(params);
  return (
    <Suspense fallback={<main className="flex-1" aria-busy="true" />}>
      <Content />
    </Suspense>
  );
}
