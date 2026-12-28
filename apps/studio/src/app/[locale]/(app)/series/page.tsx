import { Suspense } from "react";
import type { Metadata } from "next";
import { FRAME_COLUMN, FRAME_MAIN, ScreenFallback } from "@/components/studio/frame";
import { SeriesScreen } from "@/components/studio/series/series-screen";
import { pageTitle, resolveLocale } from "@/i18n/server";
import { cn } from "@/lib/utils";

function Content() {
  return (
    <main className={cn("flex-1 px-5 pt-4 pb-36 md:px-7 md:pt-10 md:pb-12", FRAME_MAIN)}>
      <div className={cn("mx-auto w-full max-w-[880px]", FRAME_COLUMN)}>
        <SeriesScreen />
      </div>
    </main>
  );
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/series">): Promise<Metadata> {
  return { title: await pageTitle(params, "series") };
}

export default async function SeriesPage({ params }: PageProps<"/[locale]/series">) {
  await resolveLocale(params);
  return (
    <Suspense fallback={<ScreenFallback />}>
      <Content />
    </Suspense>
  );
}
