import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Report } from "@/components/scan/report";
import { ScanCancelled } from "@/components/scan/scan-cancelled";
import { ScanFailed } from "@/components/scan/scan-failed";
import { ScanProgress } from "@/components/scan/scan-progress";
import { ScanPageSkeleton } from "@/components/scan/scan-skeleton";
import { pageTitle, resolveLocale } from "@/i18n/server";
import { getScanDetail } from "@/lib/scan/queries";
import { isActiveStatus } from "@/lib/scan/types";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/scans/[scanId]">): Promise<Metadata> {
  return { title: await pageTitle(params, "scan"), robots: { index: false } };
}

async function ScanContent({
  params,
}: {
  params: PageProps<"/[locale]/scans/[scanId]">["params"];
}) {
  await resolveLocale(params);
  const { scanId } = await params;
  const detail = await getScanDetail(scanId);
  if (!detail || !detail.project) notFound();
  const { scan, project, testCases, artifacts, activeScan } = detail;

  if (isActiveStatus(scan.status)) {
    return (
      <ScanProgress
        scanId={scan.id}
        projectId={project.id}
        projectName={project.name}
        targetUrl={scan.target_url}
        createdAt={scan.created_at}
        initial={{
          status: scan.status,
          started_at: scan.started_at,
          cancel_requested_at: scan.cancel_requested_at,
        }}
      />
    );
  }
  if (scan.status === "cancelled") {
    return <ScanCancelled projectId={project.id} activeScan={activeScan} />;
  }
  if (scan.status === "failed") {
    return (
      <ScanFailed
        scanId={scan.id}
        projectId={project.id}
        errorCode={scan.error_code}
        activeScan={activeScan}
      />
    );
  }
  return (
    <Report
      scan={scan}
      project={project}
      testCases={testCases}
      artifacts={artifacts}
      activeScan={activeScan}
    />
  );
}

export default function ScanPage({ params }: PageProps<"/[locale]/scans/[scanId]">) {
  return (
    <Suspense fallback={<ScanPageSkeleton />}>
      <ScanContent params={params} />
    </Suspense>
  );
}
