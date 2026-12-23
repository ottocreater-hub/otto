import { getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { Suspense } from "react";
import { ConnectView } from "@/components/studio/connect-view";
import { PageHeader } from "@/components/page-header";
import {
  FRAME_BAR,
  FRAME_COLUMN,
  FRAME_MAIN,
  FRAME_TITLE,
  ScreenBody,
  ScreenFallback,
} from "@/components/studio/frame";
import type { Metadata } from "next";
import { pageTitle, resolveLocale } from "@/i18n/server";
import { cn } from "@/lib/utils";
import { getSiteUrl } from "@/lib/env";

async function ConnectContent({ params }: { params: PageProps<"/[locale]/connect">["params"] }) {
  await connection();
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "studio.connect" });
  // O endereço da conexão é o do site configurado (NEXT_PUBLIC_SITE_URL), não o do navegador.
  const mcpUrl = `${getSiteUrl()}/api/mcp`;
  return (
    <main className={cn("flex-1 px-5 py-6 pb-24 md:px-7 md:py-10", FRAME_MAIN)}>
      <div className={cn("mx-auto w-full max-w-[720px]", FRAME_COLUMN)}>
        <header className={cn("hidden desktop:sm:flex", FRAME_BAR)}>
          <h1 className={cn("font-semibold", FRAME_TITLE)}>{t("title")}</h1>
        </header>
        <ScreenBody className="desktop:sm:max-w-[760px]">
          <PageHeader
            title={t("title")}
            description={t("lead")}
            className="desktop:sm:[&_h1]:hidden"
          />
          <ConnectView mcpUrl={mcpUrl} />
        </ScreenBody>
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
    <Suspense fallback={<ScreenFallback />}>
      <ConnectContent params={params} />
    </Suspense>
  );
}
