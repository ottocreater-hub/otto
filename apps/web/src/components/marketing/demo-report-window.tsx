"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { DinoMascot } from "@/components/brand/dino-mascot";
import { CopyPromptBlock } from "@/components/scan/copy-prompt-block";
import { SeverityBadge } from "@/components/scan/status-badges";
import { Badge } from "@/components/ui/badge";
import { formatDuration } from "@/lib/ui/format";
import { cn } from "@/lib/utils";
import { DEMO_APP, DEMO_COUNTS, DEMO_FINDINGS, DEMO_SUMMARY } from "./demo-report";
import { useInView, usePrefersReducedMotion } from "./use-in-view";

const COUNT_MS = 600;
const FIRST_FINDING_MS = 400;
const STEP_MS = 60;

/** Número que sobe de 0 até `value` em 600 ms quando `run` fica verdadeiro. Parado se `still`. */
function Counter({ value, run, still }: { value: number; run: boolean; still: boolean }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (still || !run || value === 0) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / COUNT_MS);
      setShown(Math.round(value * t));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [run, still, value]);
  return <>{still ? value : shown}</>;
}

/**
 * Janela de relatório de exemplo (o produto como herói). Mock estático marcado "Example".
 * A animação só roda quando a janela entra na tela e nunca com movimento reduzido.
 */
export function DemoReport() {
  const t = useTranslations("marketing.demo");
  const tSeverity = useTranslations("common.severity");
  const locale = useLocale();
  const [ref, inView] = useInView<HTMLDivElement>(0.3);
  const reduced = usePrefersReducedMotion();

  return (
    <div
      ref={ref}
      id="demo"
      className="relative mx-auto mt-16 max-w-[1080px] scroll-mt-24 md:mt-20"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-10 h-80 bg-[radial-gradient(closest-side,rgb(47_191_98/0.12),transparent)]"
      />
      <DinoMascot
        pose="hero"
        priority
        sizes="208px"
        className="absolute -top-24 -right-6 z-10 hidden w-40 md:block xl:-right-16 xl:w-52"
      />
      <section
        aria-label={t("label")}
        className="relative overflow-hidden rounded-xl border bg-card text-left md:rounded-2xl"
      >
        <div className="flex h-11 items-center gap-3 border-b px-4">
          <div aria-hidden="true" className="flex gap-1.5">
            <span className="size-2.5 rounded-full bg-muted" />
            <span className="size-2.5 rounded-full bg-muted" />
            <span className="size-2.5 rounded-full bg-muted" />
          </div>
          <span className="font-mono text-xs text-muted-foreground">{DEMO_APP}</span>
          <Badge variant="outline" className="ml-auto">
            {t("badge")}
          </Badge>
        </div>

        <div className="p-4 md:p-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2 md:pr-36">
            <h3 className="text-base font-semibold md:text-lg">{t("title", { app: DEMO_APP })}</h3>
            <p className="text-sm text-muted-foreground">
              {t("completed", {
                duration: formatDuration(DEMO_SUMMARY.durationSeconds * 1000, locale),
              })}
            </p>
          </div>

          <div className="mt-5 grid items-center gap-3 md:grid-cols-[auto_1fr]">
            <dl className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
              {DEMO_COUNTS.map(({ severity, count }) => (
                <div key={severity} className="rounded-xl border bg-background p-4">
                  <dt>
                    <SeverityBadge severity={severity} />
                  </dt>
                  <dd className="mt-3 font-display text-3xl font-semibold tabular-nums">
                    <span aria-label={t("count", { count, severity: tSeverity(severity) })}>
                      <Counter value={count} run={inView} still={reduced} />
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
            <p className="text-sm text-muted-foreground md:text-right">
              {t("checks", { checks: DEMO_SUMMARY.checks, skipped: DEMO_SUMMARY.skipped })}
            </p>
          </div>

          <ul className="mt-6 space-y-2">
            {DEMO_FINDINGS.map((finding, i) => (
              <li
                key={finding.titleKey}
                style={{ animationDelay: `${FIRST_FINDING_MS + i * STEP_MS}ms` }}
                className={cn(
                  "flex flex-col gap-1.5 rounded-xl border bg-background px-4 py-3 fill-mode-both md:flex-row md:items-center md:gap-3",
                  i >= 3 && "hidden md:flex",
                  !reduced && !inView && "opacity-0",
                  !reduced && inView && "animate-in fade-in slide-in-from-bottom-2",
                )}
                data-reveal=""
              >
                <SeverityBadge severity={finding.severity} className="w-fit" />
                <span className="text-[15px] font-medium">{t(finding.titleKey)}</span>
                <span className="font-mono text-xs text-muted-foreground md:ml-auto">
                  {finding.path}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-6">
            <CopyPromptBlock prompt={t("prompt")} />
          </div>
        </div>
      </section>
    </div>
  );
}
