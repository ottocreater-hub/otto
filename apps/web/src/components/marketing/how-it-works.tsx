import { useTranslations } from "next-intl";
import { DinoMascot } from "@/components/brand/dino-mascot";
import { SeverityBadge } from "@/components/scan/status-badges";
import { Link2 } from "lucide-react";
import { Container, SectionHeading } from "./section-heading";
import { Reveal } from "./reveal";

function UrlIllustration() {
  return (
    <div className="flex items-center gap-2 rounded-full border bg-card px-4 py-2.5 font-mono text-sm text-muted-foreground">
      <Link2 aria-hidden="true" className="size-4" />
      <span>https://your-app.com</span>
      <span
        aria-hidden="true"
        className="h-4 w-px animate-caret bg-primary motion-reduce:animate-none"
      />
    </div>
  );
}

function FindingsIllustration() {
  return (
    <div className="w-full max-w-[220px] space-y-2">
      {(["critical", "high"] as const).map((severity, i) => (
        <div key={severity} className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2">
          <SeverityBadge severity={severity} />
          <span
            aria-hidden="true"
            className={i === 0 ? "h-2 w-16 rounded bg-muted" : "h-2 w-10 rounded bg-muted"}
          />
        </div>
      ))}
    </div>
  );
}

const STEPS = [
  { n: "01", key: "step1", art: <UrlIllustration /> },
  { n: "02", key: "step2", art: <DinoMascot pose="scanning" sizes="112px" className="w-28" /> },
  { n: "03", key: "step3", art: <FindingsIllustration /> },
] as const;

export function HowItWorks() {
  const t = useTranslations("marketing.how");
  return (
    <section id="how-it-works" className="scroll-mt-24 py-16 md:py-24">
      <Container>
        <Reveal>
          <SectionHeading eyebrow={t("eyebrow")} title={t("title")}>
            {t("lead")}
          </SectionHeading>
        </Reveal>
        <Reveal className="mt-12 grid gap-3 md:grid-cols-3 md:gap-4">
          {STEPS.map((step) => (
            <article key={step.n} className="rounded-2xl border bg-card p-6 md:p-8">
              <div className="flex h-36 items-center justify-center overflow-hidden rounded-xl border bg-background">
                {step.art}
              </div>
              <p className="mt-6 font-mono text-sm text-primary">{step.n}</p>
              <h3 className="mt-3 font-display text-2xl font-semibold tracking-[-0.02em]">
                {t(`${step.key}.title`)}
              </h3>
              <p className="mt-2 text-muted-foreground">{t(`${step.key}.text`)}</p>
            </article>
          ))}
        </Reveal>
      </Container>
    </section>
  );
}
