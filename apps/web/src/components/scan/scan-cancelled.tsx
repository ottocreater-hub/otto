import { CircleSlash } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { RunScanButton, type ActiveScanRef } from "@/components/scan/run-scan-button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

/** Scan `cancelled` (spec 05 §2.5): sem mascote, nada de pose de bug. */
export function ScanCancelled({
  projectId,
  activeScan,
}: {
  projectId: string;
  activeScan: ActiveScanRef;
}) {
  const t = useTranslations("scan.cancelled");
  return (
    <main className="mx-auto w-full max-w-[1120px] px-5 py-8 md:px-8 md:py-12">
      <Card className="items-center px-5 py-12 text-center md:py-16">
        <CircleSlash aria-hidden="true" className="size-10 text-muted-foreground" />
        <h1 className="mt-4 font-display text-2xl font-semibold tracking-[-0.02em] md:text-[28px]">
          {t("title")}
        </h1>
        <p className="mt-2 text-[15px] text-muted-foreground">{t("description")}</p>
        <div className="mt-8 flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <RunScanButton
            projectId={projectId}
            activeScan={activeScan}
            size="xl"
            label={t("again")}
            className="max-sm:w-full"
          />
          <Button asChild variant="ghost" size="xl">
            <Link href={`/projects/${projectId}`}>{t("back")}</Link>
          </Button>
        </div>
      </Card>
    </main>
  );
}
