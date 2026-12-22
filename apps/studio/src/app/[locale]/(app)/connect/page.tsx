import { getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { Suspense } from "react";
import { ConnectView } from "@/components/studio/connect-view";
import { PageHeader } from "@/components/page-header";
import type { Metadata } from "next";
import { pageTitle, resolveLocale } from "@/i18n/server";
import { getSiteUrl } from "@/lib/env";

async function ConnectContent({ params }: { params: PageProps<"/[locale]/connect">["params"] }) {
  await connection();
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "studio.connect" });
  // O endereço da conexão é o do site configurado (NEXT_PUBLIC_SITE_URL), não o do navegador.
  const mcpUrl = `${getSiteUrl()}/api/mcp`;
  return (
    <main className="flex-1 px-5 py-6 pb-24 md:px-7 md:py-10">
      <div className="mx-auto w-full max-w-[720px]">
        <PageHeader title={t("title")} description={t("lead")} />
        <ConnectView mcpUrl={mcpUrl} />
      </div>
    </main>
  );
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/connect">): Promise<Metadata> {
  return { title: await pageTitle(params, "connect") };
}

export default function ConnectPage({ params }: PageProps<"/[locale]/connect">) {
  return (
    <Suspense fallback={<main className="flex-1" aria-busy="true" />}>
      <ConnectContent params={params} />
    </Suspense>
  );
}
