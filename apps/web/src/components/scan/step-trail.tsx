import { useTranslations } from "next-intl";
import { Fragment } from "react";
import { Spinner } from "@/components/ui/spinner";
import { PROGRESS_STEPS, stepStates } from "@/lib/scan/progress";
import type { ScanStatus } from "@/lib/ui/labels";
import { cn } from "@/lib/utils";

/** Trilha de 4 etapas (spec 05 §2.1): horizontal no desktop, vertical no mobile. Sem barra de porcentagem. */
export function StepTrail({ status }: { status: ScanStatus }) {
  const t = useTranslations("scan.steps");
  const tStatus = useTranslations("common.scanStatus");
  const states = stepStates(status);
  return (
    <ol
      aria-label={t("label")}
      className="mt-8 flex w-full max-w-xl flex-col items-start gap-1 text-left md:flex-row md:items-center md:gap-2 md:text-center"
    >
      {PROGRESS_STEPS.map((step, i) => {
        const state = states[i];
        return (
          <Fragment key={step.status}>
            <li
              aria-current={state === "current" ? "step" : undefined}
              className="flex items-center gap-2 text-sm"
            >
              {state === "current" ? (
                <Spinner
                  role="presentation"
                  aria-hidden="true"
                  className="size-4 text-primary motion-reduce:animate-none"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-2.5 shrink-0 rounded-full",
                    state === "done" ? "bg-primary" : "border-2 border-border",
                    "m-[3px]",
                  )}
                />
              )}
              <span
                className={cn(
                  state === "done" && "text-foreground",
                  state === "current" && "font-medium text-foreground",
                  state === "todo" && "text-muted-foreground",
                )}
              >
                {tStatus(step.status)}
                <span className="sr-only">
                  {state === "done"
                    ? ` ${t("done")}`
                    : state === "current"
                      ? ` ${t("current")}`
                      : ""}
                </span>
              </span>
            </li>
            {i < PROGRESS_STEPS.length - 1 ? (
              <li
                aria-hidden="true"
                className={cn(
                  "ml-[9px] h-4 w-px md:ml-0 md:h-px md:w-auto md:flex-1",
                  states[i + 1] !== "todo" ? "bg-primary" : "bg-border",
                )}
              />
            ) : null}
          </Fragment>
        );
      })}
    </ol>
  );
}
