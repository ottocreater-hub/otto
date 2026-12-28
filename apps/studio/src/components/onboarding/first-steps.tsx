"use client";

import { CheckIcon } from "@/components/icons";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useCardUrl } from "@/components/studio/card-url";
import { useCards } from "@/components/studio/cards-provider";
import { useOnboarding } from "@/components/onboarding/onboarding-provider";
import { Button } from "@/components/ui/button";
import { getCardsClient } from "@/lib/cards/client";
import { isConnected, TOKEN_COLUMNS, type ApiTokenRow } from "@/lib/cards/tokens";
import { checklistState, firstSteps, type FirstStepId } from "@/lib/onboarding/rules";
import { cn } from "@/lib/utils";

/** `null` enquanto não se sabe: assim a lista não pisca "falta conectar" para quem já conectou. */
function useConnection(enabled: boolean): boolean | null {
  const [connected, setConnected] = useState<boolean | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    async function load() {
      if (document.visibilityState !== "visible") return;
      const { data, error } = await getCardsClient().from("api_tokens").select(TOKEN_COLUMNS);
      if (!alive || error || !data) return;
      setConnected(isConnected(data as unknown as ApiTokenRow[]));
    }
    void load();
    const timer = window.setInterval(() => void load(), 15_000);
    document.addEventListener("visibilitychange", load);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [enabled]);
  return connected;
}

/** No celular a área de toque tem pelo menos 44 px. */
const TOUCH = "min-h-11 min-w-11 shrink-0 md:min-h-0";

/** Lista "Primeiros passos" da tela Hoje. Os itens se marcam sozinhos pelos dados reais. */
export function FirstSteps() {
  const t = useTranslations("studio.onboarding.checklist");
  const { prefs, dismiss } = useOnboarding();
  const { cards, state } = useCards();
  const { open } = useCardUrl();
  const enabled = prefs.onboardedAt !== null && prefs.checklistDismissedAt === null;
  const connected = useConnection(enabled);
  const ready = enabled && state === "ready" && connected !== null;
  const steps = firstSteps(cards, connected === true);
  const view = ready ? checklistState(prefs, steps) : "hidden";

  useEffect(() => {
    if (view === "complete") dismiss();
  }, [view, dismiss]);

  if (view !== "visible") return null;

  function dismissList() {
    dismiss();
    // No celular o "Conectar ao Claude" não está no menu de baixo: diz onde ficou. O cabeçalho só existe lá.
    const phone = (document.querySelector(".app-header")?.getClientRects().length ?? 0) > 0;
    if (!connected && phone) toast(t("laterHint"));
  }

  const done = steps.filter((s) => s.done).length;
  const undated = cards.find((c) => c.scheduled_date === null && c.record_date === null);

  function action(id: FirstStepId) {
    if (id === "claude") {
      return (
        <Button asChild variant="link" size="sm" className={TOUCH}>
          <Link href="/connect">{t("claudeAction")}</Link>
        </Button>
      );
    }
    return (
      <Button
        variant="link"
        size="sm"
        className={TOUCH}
        onClick={() => open(id === "date" && undated ? undated.id : "new")}
      >
        {t(id === "card" ? "cardAction" : "dateAction")}
      </Button>
    );
  }

  return (
    <section aria-labelledby="first-steps" className="rounded-[16px] bg-muted p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 id="first-steps" className="font-display text-xl font-semibold tracking-tight">
            {t("title")}
          </h2>
          <p className="text-sm text-muted-foreground tabular-nums">
            {t("progress", { done, total: steps.length })}
          </p>
        </div>
        <Button variant="link" size="sm" className={TOUCH} onClick={dismissList}>
          {t("dismiss")}
        </Button>
      </div>
      <div aria-hidden="true" className="mt-3 h-1.5 overflow-hidden rounded-full bg-border">
        <span
          className="block h-full rounded-full bg-primary transition-[width] duration-180 ease-dino motion-reduce:transition-none"
          style={{ width: `${(done / steps.length) * 100}%` }}
        />
      </div>
      <ul className="mt-4 divide-y">
        {steps.map((step) => (
          <li key={step.id} className="flex min-h-14 flex-wrap items-center gap-3 py-2">
            <span
              aria-hidden="true"
              className={cn(
                "flex size-[22px] shrink-0 items-center justify-center rounded-full border border-muted-foreground/80",
                step.done && "border-primary bg-primary text-primary-foreground",
              )}
            >
              {step.done ? <CheckIcon className="size-3" /> : null}
            </span>
            <span
              className={cn(
                "min-w-0 flex-1 text-sm font-medium",
                step.done && "text-muted-foreground",
              )}
            >
              {t(step.id)}
              <span className="sr-only">{`: ${t(step.done ? "done" : "todo")}`}</span>
            </span>
            {step.done ? null : action(step.id)}
          </li>
        ))}
      </ul>
    </section>
  );
}
