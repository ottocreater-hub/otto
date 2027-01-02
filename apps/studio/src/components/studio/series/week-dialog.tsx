"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { useCards } from "@/components/studio/cards-provider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { ContentSeries, ScriptTemplate, WeekPlan } from "@/lib/series/model";
import { planNextWeek } from "@/lib/series/week";
import { todayLocal } from "@/lib/cards/calendar";
import type { ContentCard } from "@/lib/cards/model";
import { formatTime, formatWeekday, localDate } from "@/lib/ui/format";
import { cn } from "@/lib/utils";
import { FORM_DIALOG } from "./series-form-dialog";
import { sessionWatch } from "@/lib/auth/session-gone";

type Template = Pick<ScriptTemplate, "name" | "hook" | "script">;

/** A próxima semana de uma série, contra os cartões de agora. */
export function useWeekPlan() {
  const locale = useLocale();
  return (series: ContentSeries, template: Template | null, cards: readonly ContentCard[]) =>
    planNextWeek({
      series,
      template,
      cards,
      today: todayLocal(),
      dayLabel: (date) =>
        `${formatWeekday(date, locale).replace(/\.$/, "")} ${localDate(date).getDate()}`,
    });
}

/** Prévia da semana. Grava exatamente as linhas mostradas; quem já existe fica como está. */
export function WeekDialog({
  open,
  series,
  template,
  onClose,
  onCloseFocus,
}: {
  open: boolean;
  series: ContentSeries;
  template: Template | null;
  onClose: () => void;
  onCloseFocus: () => void;
}) {
  const t = useTranslations("studio.series");
  const tc = useTranslations("studio.card");
  const tm = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const { cards, createSeriesWeek, reload } = useCards();
  const plan = useWeekPlan();
  const week: WeekPlan = plan(series, template, cards);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const day = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long" });
  const range = {
    start: day.format(localDate(week.start)),
    end: day.format(localDate(week.end)),
  };
  const count = week.rows.length;

  // fechou pela mão da pessoa: a resposta que ainda vier não fecha o que estiver aberto agora
  const left = useRef(false);

  function leave() {
    left.current = true;
    onClose();
  }

  function done(created: number) {
    if (!left.current) onClose();
    if (created === 0) {
      toast(t("weekAlready"));
      return;
    }
    toast(t("weekCreated", { count: created }), {
      action: {
        label: t("see"),
        onClick: () => {
          if (!sessionWatch.hold()) router.push(`/calendar?view=week&d=${week.start}`);
        },
      },
    });
  }

  async function submit() {
    setBusy(true);
    setError(null);
    const rows = week.rows;
    const created = await createSeriesWeek(rows);
    if (created) {
      done(created.length);
      return;
    }
    // a resposta pode ter se perdido: relê antes de dizer que falhou
    const fresh = await reload();
    if (fresh && plan(series, template, fresh).rows.length === 0) {
      done(rows.length);
      return;
    }
    setBusy(false);
    const why = t(fresh ? "error" : "unconfirmed");
    // a pessoa já fechou a caixa: o motivo vai num aviso
    if (left.current) toast.error(`${t("week")} · ${series.name}`, { description: why });
    else setError(why);
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && leave()}>
      <DialogContent
        showCloseButton={false}
        className={FORM_DIALOG}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          onCloseFocus();
        }}
      >
        <DialogTitle className="text-xl font-semibold tracking-[-0.014em]">{t("week")}</DialogTitle>
        <DialogDescription>
          {count === 0
            ? t("weekAlready")
            : template
              ? t("weekText", { ...range, template: template.name })
              : t("weekTextNoTemplate", range)}
        </DialogDescription>
        <ul>
          {week.days.map((d) => (
            <li
              key={d.date}
              className={cn(
                "flex items-baseline gap-3 border-t py-3 text-sm",
                d.existing && "text-muted-foreground",
              )}
            >
              <span className={cn("w-16 shrink-0", !d.existing && "font-semibold")}>
                {`${formatWeekday(d.date, locale).replace(/\.$/, "")} ${localDate(d.date).getDate()}`}
              </span>
              <span className="min-w-0 flex-1 wrap-anywhere">
                {d.existing ? d.existing.title : d.row.title}
              </span>
              <span className="shrink-0 text-muted-foreground tabular-nums">
                {d.existing
                  ? t("exists")
                  : d.row.scheduled_time
                    ? formatTime(d.row.scheduled_time, locale)
                    : null}
              </span>
            </li>
          ))}
        </ul>
        {error ? (
          <p role="alert" className="text-[13px] leading-[18px] text-destructive">
            {error}
          </p>
        ) : null}
        {/* no celular: um embaixo do outro, o de criar em cima */}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
          {count === 0 ? (
            <Button type="button" variant="secondary" size="xl" onClick={leave}>
              {tm("close")}
            </Button>
          ) : (
            <>
              <Button type="button" variant="secondary" size="xl" onClick={leave}>
                {tc("cancel")}
              </Button>
              <Button type="button" size="xl" disabled={busy} onClick={submit}>
                {busy ? tc("creating") : t("weekSubmit", { count })}
              </Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
