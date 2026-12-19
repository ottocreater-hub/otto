import { CircleX, Compass, Info, Unplug, type LucideIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { DinoMascot, type MascotPose } from "@/components/brand/dino-mascot";
import { CheckDetails } from "@/components/scan/check-details";
import { EvidenceScreenshot } from "@/components/scan/evidence-screenshot";
import { EvidenceTabs } from "@/components/scan/evidence-tabs";
import { NotTested } from "@/components/scan/not-tested";
import { ReportMenu } from "@/components/scan/report-menu";
import { RunScanButton, type ActiveScanRef } from "@/components/scan/run-scan-button";
import { TestStatusBadge } from "@/components/scan/status-badges";
import { UrlText } from "@/components/scan/url-text";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { httpStatusClass } from "@/lib/scan/brief";
import { scanDurationText } from "@/lib/scan/duration";
import { parseInitialLoadEvidence, parseScanSummary } from "@/lib/scan/evidence";
import type { ProjectView } from "@/lib/scan/queries";
import type { ScanView, TestCaseView, ArtifactView } from "@/lib/scan/types";
import type { Locale } from "@/i18n/locales";
import { formatDateTime, formatSeconds } from "@/lib/ui/format";
import type { TestStatus } from "@/lib/ui/labels";
import { safeHttpUrl } from "@/lib/ui/safe-url";
import { cn } from "@/lib/utils";

/** Pose e fundo do cabeçalho (spec 06 §1.1, semana 1). `failed` do app ≠ "o Dino não conseguiu". */
export function reportHeadline(status: TestStatus | null): {
  pose: MascotPose;
  key: "passed" | "failed" | "inconclusive";
  inconclusive: boolean;
} {
  if (status === "passed") return { pose: "no-issues", key: "passed", inconclusive: false };
  if (status === "failed") return { pose: "found-bug", key: "failed", inconclusive: false };
  return { pose: "couldnt-test", key: "inconclusive", inconclusive: true };
}

function Meta({ scan, viewports }: { scan: ScanView; viewports: string[] }) {
  const t = useTranslations("scan.report");
  const tViewport = useTranslations("common.viewport");
  const locale = useLocale() as Locale;
  const duration = scanDurationText(scan, locale);
  const names = (viewports.length > 0 ? viewports : ["desktop"]).map((v) =>
    v === "desktop" || v === "tablet" || v === "mobile" ? tViewport(v) : v,
  );
  const started = scan.started_at ?? scan.created_at;
  return (
    <p className="text-sm text-muted-foreground">
      {t.rich(duration ? "metaWithDuration" : "meta", {
        date: formatDateTime(started, locale),
        duration: duration ?? "",
        viewports: names.join(", "),
        dateTag: (chunks) => <time dateTime={started}>{chunks}</time>,
      })}
    </p>
  );
}

function SummaryCard({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("rounded-xl border bg-card p-4", className)}>
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className="mt-3 font-display text-3xl tabular-nums">{children}</div>
    </div>
  );
}

function WhatHappened({
  status,
  evidence,
}: {
  status: TestStatus;
  evidence: ReturnType<typeof parseInitialLoadEvidence>;
}) {
  const t = useTranslations("scan.report.what");
  const tReason = useTranslations("report.inconclusive");
  if (status === "passed") return null;
  const failed = status === "failed";
  const Icon: LucideIcon = failed ? CircleX : Unplug;
  // A frase é montada a partir da evidência (contrato validado), nunca de `test_cases.observed`.
  const text = failed
    ? evidence.httpStatus !== null
      ? t("failedText", { status: evidence.httpStatus, redirects: evidence.redirectChain.length })
      : null
    : evidence.blockedByPolicy
      ? t("blockedByPolicy")
      : tReason(evidence.inconclusiveReason ?? "navigation_failed");
  return (
    <Alert
      role="status"
      className={cn(
        "mt-4",
        failed
          ? "border-sev-critical-fg/20 bg-sev-critical text-sev-critical-fg"
          : "border-status-inconclusive-fg/20 bg-status-inconclusive text-status-inconclusive-fg",
      )}
    >
      <Icon aria-hidden="true" />
      <AlertTitle>
        {failed ? t("failedTitle", { status: evidence.httpStatus ?? "—" }) : t("inconclusiveTitle")}
      </AlertTitle>
      <AlertDescription className="text-current/90">
        {text ? <p>{text}</p> : null}
        {!failed ? <p>{t("notNecessarily")}</p> : null}
      </AlertDescription>
    </Alert>
  );
}

/** Relatório de um scan `completed` (spec 06 §1–3 e §5; achados ficam para a semana 2+). */
export function Report({
  scan,
  project,
  testCases,
  artifacts,
  activeScan,
}: {
  scan: ScanView;
  project: ProjectView;
  testCases: TestCaseView[];
  artifacts: ArtifactView[];
  activeScan: ActiveScanRef;
}) {
  const t = useTranslations("scan.report");
  const tCommon = useTranslations("common");
  const tCategory = useTranslations("common.category");
  const locale = useLocale() as Locale;
  const testCase =
    testCases.find((c) => c.category === "navigation" && c.name === "initial_load") ??
    testCases[0] ??
    null;
  const evidence = parseInitialLoadEvidence(testCase?.evidence);
  const summary = parseScanSummary(scan.summary);
  const status: TestStatus | null = testCase?.status ?? null;
  const head = reportHeadline(status);
  const shownUrl = evidence.finalUrl ?? scan.target_url;
  const consoleErrors =
    evidence.console.filter((c) => c.level === "error").length + evidence.pageErrors.length;

  const screenshotIds = new Set(
    artifacts.filter((a) => a.artifact_type === "screenshot").map((a) => a.id),
  );
  const artifactId =
    evidence.artifactIds.find((id) => screenshotIds.has(id)) ?? [...screenshotIds][0] ?? null;

  return (
    <main className="mx-auto w-full max-w-[1120px] px-5 py-8 md:px-8 md:py-12">
      <nav aria-label={t("breadcrumb")} className="pb-6 text-sm font-medium text-muted-foreground">
        <Link href="/dashboard" className="hover:text-foreground hover:underline">
          {t("dashboard")}
        </Link>{" "}
        /{" "}
        <Link href={`/projects/${project.id}`} className="hover:text-foreground hover:underline">
          {project.name}
        </Link>{" "}
        / <span aria-current="page">{t("report")}</span>
      </nav>

      <Card
        className={cn(
          "flex-col items-start gap-5 p-5 sm:flex-row sm:items-center md:p-6",
          head.inconclusive && "border-status-inconclusive-fg/20 bg-status-inconclusive",
        )}
      >
        <DinoMascot pose={head.pose} className="w-20 shrink-0 md:w-28" sizes="112px" />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h1
            className={cn(
              "font-display text-2xl leading-tight font-semibold tracking-[-0.02em] md:text-[28px]",
              head.inconclusive && "text-status-inconclusive-fg",
            )}
          >
            {t(`headline.${head.key}`)}
          </h1>
          <UrlText url={shownUrl} href={safeHttpUrl(shownUrl) ?? undefined} />
          <Meta scan={scan} viewports={summary.viewports} />
        </div>
        <div className="flex w-full gap-2 sm:ml-auto sm:w-auto">
          <RunScanButton
            projectId={project.id}
            activeScan={activeScan}
            variant="outline"
            size="lg"
            label={t("runAgain")}
            icon="retry"
            className="max-sm:flex-1"
          />
          <ReportMenu projectId={project.id} />
        </div>
      </Card>

      {testCase ? (
        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3">
          <SummaryCard label={t("summary.status")}>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <TestStatusBadge status={testCase.status} />
              <span className={cn("font-mono", httpStatusClass(evidence.httpStatus))}>
                {evidence.httpStatus ?? "—"}
              </span>
            </span>
          </SummaryCard>
          <SummaryCard label={t("summary.loadTime")}>
            {evidence.loadMs !== null ? formatSeconds(evidence.loadMs, locale) : "—"}
          </SummaryCard>
          <SummaryCard label={t("summary.consoleErrors")} className="max-md:col-span-2">
            <span className={consoleErrors > 0 ? "text-sev-high-fg" : "text-muted-foreground"}>
              {consoleErrors}
            </span>
          </SummaryCard>
        </div>
      ) : null}

      <p className="mt-4 flex gap-2 text-sm text-muted-foreground">
        <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span>
          {t.rich("disclaimer", {
            link: (chunks) => (
              <a href="#not-tested" className="text-foreground underline underline-offset-3">
                {chunks}
              </a>
            ),
          })}
        </span>
      </p>

      {testCase && status ? (
        <section aria-labelledby="page-loads-heading" className="mt-10">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h2 id="page-loads-heading" className="font-display text-2xl font-semibold">
              {tCommon("initialLoad")}
            </h2>
            <TestStatusBadge status={status} />
            <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <Compass aria-hidden="true" className="size-4" />
              {tCategory(testCase.category)}
            </span>
          </div>
          <p className="mt-2 text-[15px] text-muted-foreground">
            {t("checked", { url: scan.target_url })}
          </p>

          <WhatHappened status={status} evidence={evidence} />
          {status === "passed" && evidence.httpStatus !== null ? (
            <p className="mt-2 text-[15px]">
              {t("what.passedText", {
                status: evidence.httpStatus,
                redirects: evidence.redirectChain.length,
              })}
            </p>
          ) : null}

          <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <EvidenceScreenshot artifactId={artifactId} finalUrl={evidence.finalUrl} />
            <CheckDetails evidence={evidence} />
          </div>

          <EvidenceTabs
            console={evidence.console}
            pageErrors={evidence.pageErrors}
            network={evidence.network}
            truncated={evidence.truncated}
          />
        </section>
      ) : (
        <p className="mt-10 text-sm text-muted-foreground">{t("noResults")}</p>
      )}

      <NotTested />
    </main>
  );
}
