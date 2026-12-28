import { Suspense } from "react";
import type { Metadata } from "next";
import { FRAME_COLUMN, FRAME_MAIN, ScreenFallback } from "@/components/studio/frame";
import { NumbersView } from "@/components/studio/numbers/numbers-view";
import { pageTitle, resolveLocale } from "@/i18n/server";
import { cn } from "@/lib/utils";

function Content() {
  return (
    <main className={cn("flex-1 px-5 pt-4 pb-36 md:px-7 md:pt-10 md:pb-12", FRAME_MAIN)}>
      <div className={cn("mx-auto w-full max-w-[1040px]", FRAME_COLUMN)}>
        <NumbersView />
      </div>
    </main>
  );
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/numbers">): Promise<Metadata> {
  return { title: await pageTitle(params, "numbers") };
}

export default async function NumbersPage({ params }: PageProps<"/[locale]/numbers">) {
  await resolveLocale(params);
  return (
    <Suspense fallback={<ScreenFallback />}>
      <Content />
    </Suspense>
  );
}
