import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { ProjectMenu } from "@/components/dashboard/project-menu";
import { LatestScanBlock } from "@/components/scan/latest-scan-block";
import { RunScanButton, type ActiveScanRef } from "@/components/scan/run-scan-button";
import { UrlText } from "@/components/scan/url-text";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { ProjectView, ScanWithBrief } from "@/lib/scan/queries";
import { isActiveStatus } from "@/lib/scan/types";
import { displayUrl } from "@/lib/ui/url";
import { safeHttpUrl } from "@/lib/ui/safe-url";

function linkKey(scan: ScanWithBrief): "progress" | "report" | "details" {
  if (isActiveStatus(scan.status)) return "progress";
  if (scan.status === "completed") return "report";
  return "details";
}

export function ProjectCard({
  project,
  latest,
  activeScan,
}: {
  project: ProjectView;
  latest: ScanWithBrief | null;
  activeScan: ActiveScanRef;
}) {
  const t = useTranslations("dashboard.card");
  return (
    <Card className="relative gap-4 py-5 transition-colors hover:border-foreground/20">
      <CardHeader className="px-5">
        <CardTitle className="truncate text-lg font-semibold tracking-[-0.01em]">
          <Link href={`/projects/${project.id}`} className="after:absolute after:inset-0">
            {project.name}
          </Link>
        </CardTitle>
        <CardDescription className="relative z-10 min-w-0">
          <UrlText
            url={displayUrl(project.base_url)}
            href={safeHttpUrl(project.base_url) ?? undefined}
            truncate
            className="text-muted-foreground"
          />
        </CardDescription>
        <CardAction>
          <ProjectMenu projectId={project.id} url={project.base_url} />
        </CardAction>
      </CardHeader>
      <CardContent className="px-5">
        <LatestScanBlock scan={latest} />
      </CardContent>
      <CardFooter className="gap-2 px-5">
        <RunScanButton
          projectId={project.id}
          activeScan={activeScan}
          size="sm"
          variant="outline"
          className="relative z-10 max-sm:flex-1"
        />
        {latest ? (
          <Button asChild variant="ghost" size="sm" className="relative z-10 ml-auto max-sm:flex-1">
            <Link href={`/scans/${latest.id}`}>
              {t(linkKey(latest))}
              <ArrowRight aria-hidden="true" data-icon="inline-end" />
            </Link>
          </Button>
        ) : null}
      </CardFooter>
    </Card>
  );
}
