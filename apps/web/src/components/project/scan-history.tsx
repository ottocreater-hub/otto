import { ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { ScanResultLine } from "@/components/scan/latest-scan-block";
import { ScanStatusBadge } from "@/components/scan/status-badges";
import { Item, ItemActions, ItemContent, ItemGroup, ItemTitle } from "@/components/ui/item";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { scanDurationText } from "@/lib/scan/duration";
import type { ScanWithBrief } from "@/lib/scan/queries";
import { isActiveStatus } from "@/lib/scan/types";
import { formatDateTime, formatStarted } from "@/lib/ui/format";

function StartedCell({ scan }: { scan: ScanWithBrief }) {
  const locale = useLocale();
  const iso = scan.started_at ?? scan.created_at;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <time dateTime={iso} className="cursor-default">
          {formatStarted(iso, locale)}
        </time>
      </TooltipTrigger>
      <TooltipContent>{formatDateTime(iso, locale)}</TooltipContent>
    </Tooltip>
  );
}

/** Histórico: tabela no desktop (linha inteira clicável), lista de `Item` no mobile (spec 05 §1.1/1.2). */
export function ScanHistory({ scans }: { scans: ScanWithBrief[] }) {
  const t = useTranslations("project.history");
  const locale = useLocale();
  return (
    <>
      <div className="hidden overflow-hidden rounded-xl border bg-card md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">{t("started")}</TableHead>
              <TableHead>{t("status")}</TableHead>
              <TableHead>{t("result")}</TableHead>
              <TableHead className="text-right">{t("duration")}</TableHead>
              <TableHead className="w-12">
                <span className="sr-only">{t("openScan")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {scans.map((scan) => {
              const duration = scanDurationText(scan, locale);
              return (
                <TableRow key={scan.id} className="relative cursor-pointer">
                  <TableCell className="pl-5">
                    <Link
                      href={`/scans/${scan.id}`}
                      className="after:absolute after:inset-0 focus-visible:outline-none"
                    >
                      <span className="sr-only">{t("openScan")} </span>
                      <StartedCell scan={scan} />
                    </Link>
                  </TableCell>
                  <TableCell>
                    <ScanStatusBadge status={scan.status} />
                  </TableCell>
                  <TableCell>
                    {scan.status === "completed" || isActiveStatus(scan.status) ? (
                      <ScanResultLine scan={scan} />
                    ) : scan.status === "failed" ? (
                      <span className="text-sm text-status-inconclusive-fg">
                        {t("couldntTest")}
                      </span>
                    ) : (
                      <span className="text-sm text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-muted-foreground">
                    {duration ?? "—"}
                  </TableCell>
                  <TableCell>
                    <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <ItemGroup className="gap-2 md:hidden">
        {scans.map((scan) => (
          <Item key={scan.id} asChild variant="outline">
            <Link href={`/scans/${scan.id}`}>
              <ItemContent>
                <ItemTitle>
                  <time dateTime={scan.started_at ?? scan.created_at}>
                    {formatStarted(scan.started_at ?? scan.created_at, locale)}
                  </time>
                </ItemTitle>
                <ScanResultLine scan={scan} />
              </ItemContent>
              <ItemActions>
                <ScanStatusBadge status={scan.status} />
                <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
              </ItemActions>
            </Link>
          </Item>
        ))}
      </ItemGroup>
    </>
  );
}
