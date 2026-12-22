import { Suspense } from "react";
import { BoardView } from "@/components/studio/board-view";
import type { Metadata } from "next";
import { pageTitle, resolveLocale } from "@/i18n/server";

function Content() {
  return (
    <main className="flex-1 px-5 pt-4 pb-36 md:px-7 md:pt-10 md:pb-12">
      <div className="mx-auto w-full max-w-[1400px]">
        <BoardView />
      </div>
    </main>
  );
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/board">): Promise<Metadata> {
  return { title: await pageTitle(params, "board") };
}

export default async function BoardPage({ params }: PageProps<"/[locale]/board">) {
  await resolveLocale(params);
  return (
    <Suspense fallback={<main className="flex-1" aria-busy="true" />}>
      <Content />
    </Suspense>
  );
}
