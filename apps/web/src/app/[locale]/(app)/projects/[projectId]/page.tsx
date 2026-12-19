import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { ProjectNotice } from "@/components/project/project-notice";
import { ProjectSkeleton } from "@/components/project/project-skeleton";
import { ScanHistory } from "@/components/project/scan-history";
import { ScanResultLine } from "@/components/scan/latest-scan-block";
import { RunScanButton } from "@/components/scan/run-scan-button";
import { ScanStatusBadge } from "@/components/scan/status-badges";
import { UrlText } from "@/components/scan/url-text";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { pageTitle, resolveLocale } from "@/i18n/server";
import { scanDurationText } from "@/lib/scan/duration";
import { getProjectPage } from "@/lib/scan/queries";
import { isActiveStatus } from "@/lib/scan/types";
import { formatDate, formatRelative } from "@/lib/ui/format";
import { safeHttpUrl } from "@/lib/ui/safe-url";
import { displayUrl } from "@/lib/ui/url";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/projects/[projectId]">): Promise<Metadata> {
  return { title: await pageTitle(params, "project"), robots: { index: false } };
}

const PAGE_SIZE = 20;
const MAX_LIMIT = 200;
const NOTICE_CODES = new Set(["scan_already_active", "daily_scan_limit", "rate_limited"]);

function parseLimit(value: string | string[] | undefined): number {
  const n = typeof value === "string" ? Number.parseInt(value, 10) : NaN;
  if (!Number.isFinite(n) || n < PAGE_SIZE) return PAGE_SIZE;
  return Math.min(n, MAX_LIMIT);
}

async function ProjectContent({
  params,
  searchParams,
}: {
  params: PageProps<"/[locale]/projects/[projectId]">["params"];
  searchParams: PageProps<"/[locale]/projects/[projectId]">["searchParams"];
}) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "project" });
  const { projectId } = await params;
  const query = await searchParams;
  const limit = parseLimit(query.limit);
  const data = await getProjectPage(projectId, limit);
  if (!data) notFound();

  const { project, scans, hasMore, activeScan } = data;
  const latest = scans[0] ?? null;
  const latestDuration = latest ? scanDurationText(latest, locale) : null;
  const errorParam = typeof query.error === "string" ? query.error : null;
  const notice = errorParam && NOTICE_CODES.has(errorParam) ? errorParam : null;
  const activeRef = activeScan ? { id: activeScan.id, projectId: activeScan.project_id } : null;
  const elsewhere = activeScan !== null && activeScan.project_id !== project.id;

  const runButton = (
    <RunScanButton projectId={project.id} activeScan={activeRef} errorMode="query" size="lg" />
  );

  return (
    <main className="mx-auto w-full max-w-[1120px] px-5 pt-8 pb-28 md:px-8 md:pt-12 md:pb-12">
      <PageHeader
        eyebrow={
          <nav aria-label={t("breadcrumb")}>
            <Link href="/dashboard" className="hover:text-foreground hover:underline">
              {t("dashboard")}
            </Link>{" "}
            / <span aria-current="page">{project.name}</span>
          </nav>
        }
        title={<span className="break-words">{project.name}</span>}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <UrlText
              url={displayUrl(project.base_url)}
              href={safeHttpUrl(project.base_url) ?? undefined}
            />
            <span>· {t("added", { date: formatDate(project.created_at, locale) })}</span>
          </span>
        }
        actions={
          latest ? (
            <div className="flex flex-col items-end gap-1.5 max-md:hidden">
              {runButton}
              {elsewhere && activeScan ? (
                <Link
                  href={`/scans/${activeScan.id}`}
                  className="text-sm text-muted-foreground underline underline-offset-3 hover:text-foreground"
                >
                  {t("viewIt")}
                </Link>
              ) : null}
            </div>
          ) : null
        }
      />

      {notice ? (
        <ProjectNotice projectId={project.id} code={notice} activeScanId={activeScan?.id ?? null} />
      ) : null}

      {latest ? (
        <>
          <Card className="gap-3 py-5">
            <CardHeader className="px-5">
              <CardTitle className="text-base">{t("latest")}</CardTitle>
              <CardAction>
                <Button asChild variant="ghost" size="sm">
                  <Link href={`/scans/${latest.id}`}>
                    {isActiveStatus(latest.status)
                      ? t("viewProgress")
                      : latest.status === "completed"
                        ? t("viewReport")
                        : t("viewDetails")}
                  </Link>
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col items-start gap-2 px-5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <ScanStatusBadge status={latest.status} />
                <span className="text-sm text-muted-foreground">
                  <time dateTime={latest.created_at}>
                    {formatRelative(latest.created_at, locale)}
                  </time>
                  {latestDuration ? ` · ${t("took", { duration: latestDuration })}` : null}
                </span>
              </div>
              <ScanResultLine scan={latest} detailed />
            </CardContent>
          </Card>

          <h2 className="mt-10 mb-4 font-display text-xl font-semibold">{t("historyTitle")}</h2>
          <ScanHistory scans={scans} />
          {hasMore ? (
            <div className="mt-4 flex justify-center">
              <Button asChild variant="ghost" size="sm">
                <Link
                  href={`/projects/${project.id}?limit=${limit + PAGE_SIZE}`}
                  scroll={false}
                  replace
                >
                  {t("showMore")}
                </Link>
              </Button>
            </div>
          ) : null}

          <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/90 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
            <RunScanButton
              projectId={project.id}
              activeScan={activeRef}
              errorMode="query"
              size="xl"
              className="w-full"
            />
            {elsewhere && activeScan ? (
              <Link
                href={`/scans/${activeScan.id}`}
                className="mt-2 block text-center text-sm text-muted-foreground underline underline-offset-3"
              >
                {t("viewIt")}
              </Link>
            ) : null}
          </div>
        </>
      ) : (
        <EmptyState
          title={t("empty.title")}
          description={t("empty.description")}
          action={
            <RunScanButton
              projectId={project.id}
              activeScan={activeRef}
              errorMode="query"
              size="xl"
            />
          }
        />
      )}
    </main>
  );
}

export default function ProjectPage({
  params,
  searchParams,
}: PageProps<"/[locale]/projects/[projectId]">) {
  return (
    <Suspense fallback={<ProjectSkeleton />}>
      <ProjectContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
