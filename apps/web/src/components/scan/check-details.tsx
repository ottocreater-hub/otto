import { ChevronDown } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { UrlText } from "@/components/scan/url-text";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { httpStatusClass } from "@/lib/scan/brief";
import type { InitialLoadEvidence } from "@/lib/scan/evidence";
import type { Locale } from "@/i18n/locales";
import { formatSeconds } from "@/lib/ui/format";
import { safeHttpUrl } from "@/lib/ui/safe-url";

/** Cartão "Details" do check Page loads (spec 06 §3). Campo ausente = "—", nunca inventado. */
export function CheckDetails({ evidence }: { evidence: InitialLoadEvidence }) {
  const t = useTranslations("scan.details");
  const locale = useLocale() as Locale;
  const href = safeHttpUrl(evidence.finalUrl);
  const hops = evidence.redirectChain;
  return (
    <Card className="gap-3 py-5">
      <CardHeader className="px-5">
        <CardTitle className="text-base">{t("title")}</CardTitle>
      </CardHeader>
      <CardContent className="px-5">
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
          <dt className="text-muted-foreground">{t("finalUrl")}</dt>
          <dd className="min-w-0">
            {evidence.finalUrl ? <UrlText url={evidence.finalUrl} href={href ?? undefined} /> : "—"}
          </dd>

          <dt className="text-muted-foreground">{t("httpStatus")}</dt>
          <dd className={`font-mono ${httpStatusClass(evidence.httpStatus)}`}>
            {evidence.httpStatus ?? "—"}
          </dd>

          <dt className="text-muted-foreground">{t("redirects")}</dt>
          <dd>
            {hops.length === 0 ? (
              "0"
            ) : (
              <Collapsible>
                <span className="mr-2">{hops.length}</span>
                <CollapsibleTrigger className="group inline-flex items-center gap-1 text-muted-foreground underline underline-offset-3 hover:text-foreground">
                  <span className="group-data-[state=open]:hidden">{t("show")}</span>
                  <span className="hidden group-data-[state=open]:inline">{t("hide")}</span>
                  <ChevronDown
                    aria-hidden="true"
                    className="size-3.5 transition-transform group-data-[state=open]:rotate-180"
                  />
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <ol className="mt-2 list-decimal space-y-1 pl-5 font-mono text-[13px] break-all">
                    {hops.map((h, i) => (
                      <li key={i}>
                        {h.status !== null ? `${h.status} → ` : ""}
                        {h.url ?? "—"}
                      </li>
                    ))}
                  </ol>
                </CollapsibleContent>
              </Collapsible>
            )}
          </dd>

          <dt className="text-muted-foreground">{t("pageTitle")}</dt>
          <dd className="line-clamp-2 min-w-0 break-words">{evidence.pageTitle ?? "—"}</dd>

          <dt className="text-muted-foreground">{t("loadTime")}</dt>
          <dd className="tabular-nums">
            {evidence.loadMs !== null ? formatSeconds(evidence.loadMs, locale) : "—"}
            {evidence.domContentLoadedMs !== null ? (
              <span className="text-muted-foreground">
                {" "}
                {t("dom", { time: formatSeconds(evidence.domContentLoadedMs, locale) })}
              </span>
            ) : null}
          </dd>
        </dl>
      </CardContent>
    </Card>
  );
}
