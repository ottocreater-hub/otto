import { useTranslations } from "next-intl";
import Link from "next/link";
import { DinoMascot } from "@/components/brand/dino-mascot";
import { CopyIdButton } from "@/components/scan/copy-id-button";
import { RunScanButton, type ActiveScanRef } from "@/components/scan/run-scan-button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { scanFailureKey } from "@/lib/scan/failure";

/**
 * Scan `failed` = o Dino não conseguiu testar (spec 06 §6). Sempre roxo, sem pose de bug.
 * O texto vem de `scans.error_code`, nunca de `error_message`. Em `target_blocked` e `invalid_target`
 * "Try again" falharia de novo do mesmo jeito (e conta no limite diário): a ação principal é voltar ao projeto.
 */
export function ScanFailed({
  scanId,
  projectId,
  errorCode,
  activeScan,
}: {
  scanId: string;
  projectId: string;
  errorCode: string | null;
  activeScan: ActiveScanRef;
}) {
  const t = useTranslations("scan.failed");
  const tReason = useTranslations("errors.scan");
  const tSupport = useTranslations("scan.failed.support");
  const failure = scanFailureKey(errorCode);
  return (
    <main className="mx-auto w-full max-w-[1120px] px-5 py-8 md:px-8 md:py-12">
      <Card className="items-center border-status-inconclusive-fg/20 bg-status-inconclusive px-5 py-12 text-center">
        <DinoMascot pose="couldnt-test" className="w-36 md:w-40" sizes="160px" />
        <h1 className="mt-6 font-display text-2xl font-semibold text-status-inconclusive-fg md:text-[28px]">
          {t("title")}
        </h1>
        <p className="mt-2 text-[15px] text-foreground">{tSupport(failure.support)}</p>
        <p className="mt-2 max-w-[52ch] text-sm text-muted-foreground">{tReason(failure.code)}</p>
        <p className="mt-1 text-sm text-muted-foreground">{t("footnote")}</p>
        <div className="mt-8 flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          {failure.canRetry ? (
            <>
              <RunScanButton
                projectId={projectId}
                activeScan={activeScan}
                size="xl"
                label={t("retry")}
                icon="retry"
                className="max-sm:w-full"
              />
              <Button asChild variant="ghost" size="xl">
                <Link href={`/projects/${projectId}`}>{t("back")}</Link>
              </Button>
            </>
          ) : (
            <Button asChild size="xl" className="max-sm:w-full">
              <Link href={`/projects/${projectId}`}>{t("back")}</Link>
            </Button>
          )}
        </div>
        <p className="mt-6 flex items-center gap-1 text-xs text-muted-foreground">
          {t.rich("scanId", {
            id: scanId,
            code: (chunks) => <span className="font-mono">{chunks}</span>,
          })}
          <CopyIdButton id={scanId} />
        </p>
      </Card>
    </main>
  );
}
