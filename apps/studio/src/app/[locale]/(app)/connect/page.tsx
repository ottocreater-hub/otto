import { getTranslations } from "next-intl/server";
import path from "node:path";
import { connection } from "next/server";
import { Suspense } from "react";
import { ConnectView } from "@/components/studio/connect-view";
import { PageHeader } from "@/components/page-header";
import type { Metadata } from "next";
import { pageTitle, resolveLocale } from "@/i18n/server";

/**
 * Caminhos locais usados nos comandos de instalação (não são segredo): o node que roda o studio e o
 * conector compilado. O Claude Desktop aberto pelo Finder não vê o PATH do terminal, então o caminho é absoluto.
 */
async function ConnectContent({ params }: { params: PageProps<"/[locale]/connect">["params"] }) {
  await connection();
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "studio.connect" });
  const nodePath = process.execPath;
  const mcpFile = path.resolve(process.cwd(), "../mcp/dist/dino-mcp.mjs");
  return (
    <main className="flex-1 px-5 py-6 pb-24 md:px-8 md:pb-8">
      <div className="mx-auto w-full max-w-[760px]">
        <PageHeader title={t("title")} description={t("lead")} />
      </div>
      <ConnectView nodePath={nodePath} mcpFile={mcpFile} />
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
