import { useLocale, useTranslations } from "next-intl";
import { ScanStatusBadge, TestStatusBadge } from "@/components/scan/status-badges";
import type { Locale } from "@/i18n/locales";
import { httpStatusClass, loadTimeText } from "@/lib/scan/brief";
import type { ScanWithBrief } from "@/lib/scan/queries";
import { isActiveStatus } from "@/lib/scan/types";
import { formatRelative } from "@/lib/ui/format";
import type { ScanStatus } from "@/lib/ui/labels";

/** Linha de resultado da semana 1 ("Page loads: Passed 200 · 1.2 s · 2 console errors"). */
export function ScanResultLine({
  scan,
  detailed = false,
}: {
  scan: ScanWithBrief;
  detailed?: boolean;
}) {
  const t = useTranslations("scan.resultLine");
  const locale = useLocale() as Locale;
  const status: ScanStatus = scan.status;
  if (isActiveStatus(status)) {
    return <span className="text-sm text-muted-foreground">{t("active")}</span>;
  }
  if (status === "failed") {
    return <span className="text-sm text-status-inconclusive-fg">{t("failed")}</span>;
  }
  if (status === "cancelled") {
    return <span className="text-sm text-muted-foreground">{t("cancelled")}</span>;
  }
  const b = scan.brief;
  if (!b?.testStatus) return <span className="text-sm text-muted-foreground">—</span>;
  const loadText = detailed ? loadTimeText(b, locale) : null;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      {detailed ? <span className="text-muted-foreground">{t("checkPrefix")}</span> : null}
      <TestStatusBadge status={b.testStatus} />
      {b.httpStatus !== null ? (
        <span className={`font-mono ${httpStatusClass(b.httpStatus)}`}>{b.httpStatus}</span>
      ) : null}
      {loadText ? <span className="text-muted-foreground">· {loadText}</span> : null}
      {detailed && b.consoleErrors > 0 ? (
        <span className="text-muted-foreground">
          · {t("consoleErrors", { count: b.consoleErrors })}
        </span>
      ) : null}
    </span>
  );
}

/** "Latest scan · 2 hours ago" + badge + linha de resultado (spec 03 §2.2). */
export function LatestScanBlock({ scan }: { scan: ScanWithBrief | null }) {
  const t = useTranslations("scan.latest");
  const locale = useLocale() as Locale;
  if (!scan) {
    return <p className="text-sm text-muted-foreground">{t("none")}</p>;
  }
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="text-xs text-muted-foreground">
        {t.rich("label", {
          time: formatRelative(scan.created_at, locale),
          timeTag: (chunks) => <time dateTime={scan.created_at}>{chunks}</time>,
        })}
      </p>
      <ScanStatusBadge status={scan.status} />
      <ScanResultLine scan={scan} />
    </div>
  );
}
