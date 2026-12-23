import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CardPageView } from "@/components/studio/card-page";
import { ScreenFallback } from "@/components/studio/frame";
import { pageTitle, resolveLocale } from "@/i18n/server";
import { isCardId } from "@/lib/cards/model";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/cards/[id]">): Promise<Metadata> {
  return { title: await pageTitle(params, "card") };
}

/** Lê o idioma e o id da URL dentro do Suspense; id que não é UUID responde 404 sem tocar no banco. */
async function Content({ params }: { params: PageProps<"/[locale]/cards/[id]">["params"] }) {
  await resolveLocale(params);
  const { id } = await params;
  if (!isCardId(id)) notFound();
  return <CardPageView id={id} />;
}

export default function CardPage({ params }: PageProps<"/[locale]/cards/[id]">) {
  return (
    <Suspense fallback={<ScreenFallback />}>
      <Content params={params} />
    </Suspense>
  );
}
