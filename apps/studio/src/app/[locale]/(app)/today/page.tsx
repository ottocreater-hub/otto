import { Suspense } from "react";
import { TodayView } from "@/components/studio/today-view";
import type { Metadata } from "next";
import { pageTitle, resolveLocale } from "@/i18n/server";

function Content() {
  return (
    <main className="flex-1 pb-28 md:pb-12">
      <div className="mx-auto w-full max-w-3xl px-6 py-10 lg:py-16">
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
