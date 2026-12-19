import { CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { CopyPromptBlock } from "@/components/scan/copy-prompt-block";
import { SeverityBadge } from "@/components/scan/status-badges";
import { Badge } from "@/components/ui/badge";
import { FINDING_SOURCE } from "@/lib/ui/labels";
import { DEMO_FEATURED } from "./demo-report";
import { Reveal } from "./reveal";
import { Container, SectionHeading } from "./section-heading";

const POINTS = ["point1", "point2", "point3", "point4"] as const;

/** Screenshot desenhado em CSS (nada de print de site de terceiros). A senha aparece mascarada. */
function MockScreenshot() {
  const t = useTranslations("marketing.evidence");
  return (
    <div
      role="img"
      aria-label={t("mockLabel")}
      className="aspect-[16/10] overflow-hidden rounded-lg border bg-background p-4"
    >
      <div className="mx-auto mt-2 w-[62%] max-w-[260px] rounded-lg border bg-card p-4">
        <div className="h-2.5 w-16 rounded bg-muted" />
        <div className="mt-3 h-6 rounded border bg-background" />
        <div className="mt-3 h-6 rounded border bg-muted" />
        <div className="mt-3 h-7 rounded-md bg-primary/80" />
        <div className="mt-3 h-2 w-24 rounded bg-destructive/60" />
      </div>
    </div>
  );
}

export function Evidence() {
  const t = useTranslations("marketing.evidence");
  const tDemo = useTranslations("marketing.demo");
  const tSource = useTranslations("common.findingSource");
  const finding = DEMO_FEATURED;
  const Source = FINDING_SOURCE.rule;
  return (
    <section id="evidence" className="scroll-mt-24 py-16 md:py-24">
      <Container className="grid items-center gap-12 lg:grid-cols-2">
        <Reveal>
          <SectionHeading eyebrow={t("eyebrow")} title={t("title")}>
            {t("lead")}
          </SectionHeading>
          <ul className="mt-8 space-y-4">
            {POINTS.map((point) => (
              <li key={point} className="flex items-start gap-3">
                <CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
                <span>{t(point)}</span>
              </li>
            ))}
          </ul>
        </Reveal>
        <Reveal>
          <div className="rounded-2xl border bg-card p-5">
            <div className="flex flex-wrap items-center gap-2">
              <SeverityBadge severity={finding.severity} />
              <Badge variant="outline">{tDemo("badge")}</Badge>
              <Badge variant="outline" className="ml-auto">
                <Source.icon aria-hidden="true" />
                {tSource("rule.label")}
              </Badge>
            </div>
            <h3 className="mt-3 text-lg font-semibold">{tDemo(finding.titleKey)}</h3>
            <div className="mt-4">
              <MockScreenshot />
            </div>
            <div className="mt-4">
              <p className="text-xs font-medium text-muted-foreground">{t("network")}</p>
              <p className="mt-1 rounded-md border bg-background px-3 py-2 font-mono text-xs">
                POST /api/signup → 500
              </p>
            </div>
            <div className="mt-4">
              <CopyPromptBlock prompt={tDemo("prompt")} />
            </div>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
