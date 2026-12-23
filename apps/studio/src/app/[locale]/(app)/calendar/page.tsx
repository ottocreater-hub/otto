import { Suspense } from "react";
import { CalendarView } from "@/components/studio/calendar-view";
import { FRAME_COLUMN, FRAME_MAIN, ScreenFallback } from "@/components/studio/frame";
import type { Metadata } from "next";
import { pageTitle, resolveLocale } from "@/i18n/server";
import { cn } from "@/lib/utils";

function Content() {
  return (
    <main className={cn("flex-1 px-5 pt-4 pb-36 md:px-7 md:pt-10 md:pb-12", FRAME_MAIN)}>
      <div className={cn("mx-auto w-full max-w-[1400px]", FRAME_COLUMN)}>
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
    <Suspense fallback={<ScreenFallback />}>
      <Content />
    </Suspense>
  );
}
