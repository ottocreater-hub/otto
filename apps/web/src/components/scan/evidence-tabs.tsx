"use client";

import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ConsoleEntry, NetworkEntry, PageErrorEntry } from "@/lib/scan/evidence";
import { cn } from "@/lib/utils";

function statusClass(status: number | null): string {
  if (status === null) return "text-muted-foreground";
  if (status >= 400) return "text-sev-critical-fg";
  if (status >= 200 && status < 300) return "text-status-passed-fg";
  return "text-foreground";
}

function Rows({
  empty,
  count,
  truncated,
  children,
}: {
  empty: string;
  count: number;
  truncated: boolean;
  children: React.ReactNode;
}) {
  const t = useTranslations("scan.evidence");
  return (
    <Card className="gap-0 py-0">
      {count === 0 ? (
        <p className="px-4 py-6 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ScrollArea className="max-h-80">
          <ul>{children}</ul>
          {truncated ? (
            <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
              {t("truncated", { count })}
            </p>
          ) : null}
        </ScrollArea>
      )}
    </Card>
  );
}

const ROW =
  "flex flex-col gap-1 border-b px-4 py-2.5 font-mono text-[13px] leading-5 last:border-0 sm:flex-row sm:gap-3";

/** Console, page errors e rede. Todo texto vem do site testado: sempre texto puro, nunca HTML. */
export function EvidenceTabs({
  console: consoleEntries,
  pageErrors,
  network,
  truncated,
}: {
  console: ConsoleEntry[];
  pageErrors: PageErrorEntry[];
  network: NetworkEntry[];
  truncated: { console: boolean; pageErrors: boolean; network: boolean };
}) {
  const t = useTranslations("scan.evidence");
  return (
    <Tabs defaultValue="console" className="mt-6 gap-3">
      <TabsList className="w-full justify-start max-sm:overflow-x-auto max-sm:[scrollbar-width:none] max-sm:[&::-webkit-scrollbar]:hidden sm:w-fit">
        <TabsTrigger value="console" className="flex-none px-2.5 sm:px-3">
          {t("tabConsole", { count: consoleEntries.length })}
        </TabsTrigger>
        <TabsTrigger value="errors" className="flex-none px-2.5 sm:px-3">
          {t("tabErrors", { count: pageErrors.length })}
        </TabsTrigger>
        <TabsTrigger value="network" className="flex-none px-2.5 sm:px-3">
          {t("tabNetwork", { count: network.length })}
        </TabsTrigger>
      </TabsList>

      <TabsContent value="console">
        <Rows empty={t("emptyConsole")} count={consoleEntries.length} truncated={truncated.console}>
          {consoleEntries.map((c, i) => (
            <li key={i} className={ROW}>
              <span
                className={cn(
                  "w-14 shrink-0",
                  c.level === "error" && "text-sev-critical-fg",
                  c.level === "warning" && "text-sev-medium-fg",
                )}
              >
                {c.level ? t(c.level === "error" ? "levelError" : "levelWarning") : "—"}
              </span>
              <span className="min-w-0 break-words whitespace-pre-wrap">{c.text ?? "—"}</span>
            </li>
          ))}
        </Rows>
      </TabsContent>

      <TabsContent value="errors">
        <Rows empty={t("emptyErrors")} count={pageErrors.length} truncated={truncated.pageErrors}>
          {pageErrors.map((p, i) => (
            <li key={i} className={ROW}>
              <span className="w-14 shrink-0 text-sev-critical-fg">{t("levelError")}</span>
              <span className="min-w-0 break-words whitespace-pre-wrap">
                {p.name ? `${p.name}: ` : ""}
                {p.message ?? "—"}
              </span>
            </li>
          ))}
        </Rows>
      </TabsContent>

      <TabsContent value="network">
        <Rows empty={t("emptyNetwork")} count={network.length} truncated={truncated.network}>
          {network.map((n, i) => (
            <li key={i} className={cn(ROW, "sm:flex-col sm:gap-1")}>
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>{n.method ?? "—"}</span>
                {n.status !== null ? (
                  <span className={statusClass(n.status)}>{n.status}</span>
                ) : (
                  <span className="text-sev-critical-fg">{n.failure ?? t("failed")}</span>
                )}
                {n.blockedByPolicy ? (
                  <Badge variant="inconclusive" className="font-sans">
                    {t("blocked")}
                  </Badge>
                ) : null}
              </span>
              <span className="min-w-0 break-all">{n.url ?? "—"}</span>
            </li>
          ))}
        </Rows>
      </TabsContent>
    </Tabs>
  );
}
