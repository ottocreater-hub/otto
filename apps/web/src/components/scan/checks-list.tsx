import { CircleCheck, CircleMinus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Item, ItemContent, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import { SCOPE_CHECKS } from "@/lib/ui/scan-scope";
import type { ScanStatus } from "@/lib/ui/labels";

/** Lista de checks da execução (spec 05 §2.1). Semana 1: só "Page loads" roda; os demais já aparecem como "Not available yet". */
export function ChecksList({ status }: { status: ScanStatus }) {
  const t = useTranslations("scan.checks");
  const tCheck = useTranslations("scope.check");
  const tCategory = useTranslations("common.category");
  return (
    <Card className="mt-6 gap-2 py-4">
      <CardHeader className="px-5">
        <CardTitle className="text-base">{t("title")}</CardTitle>
      </CardHeader>
      <CardContent className="px-2">
        <ItemGroup className="gap-0">
          {SCOPE_CHECKS.map((check) => {
            const available = check.status === "available";
            const running = available && status === "running";
            const done = available && status === "analyzing";
            return (
              <Item key={check.key} size="sm" className="py-2">
                <ItemMedia variant="icon">
                  {running ? (
                    <Spinner role="presentation" aria-hidden="true" className="text-primary" />
                  ) : done ? (
                    <CircleCheck aria-hidden="true" className="text-status-passed-fg" />
                  ) : available ? (
                    <span
                      aria-hidden="true"
                      className="size-3.5 rounded-full border-2 border-border"
                    />
                  ) : (
                    <CircleMinus aria-hidden="true" className="text-muted-foreground" />
                  )}
                </ItemMedia>
                <ItemContent className="flex-row items-center justify-between gap-3">
                  <ItemTitle className={available ? undefined : "text-muted-foreground"}>
                    {tCheck(check.id)}
                  </ItemTitle>
                  <span className="hidden flex-1 text-xs text-muted-foreground sm:block">
                    {tCategory(check.category)}
                  </span>
                  <span
                    className={
                      available && (running || done)
                        ? "text-sm text-foreground"
                        : "text-sm text-muted-foreground"
                    }
                  >
                    {!available
                      ? t("unavailable")
                      : running
                        ? t("running")
                        : done
                          ? t("done")
                          : t("waiting")}
                  </span>
                </ItemContent>
              </Item>
            );
          })}
        </ItemGroup>
      </CardContent>
    </Card>
  );
}
