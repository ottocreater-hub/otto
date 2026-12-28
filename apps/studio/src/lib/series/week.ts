/**
 * Montagem da próxima semana de uma série (puro). O site mostra a prévia e grava exatamente `rows`; quem já existe
 * ocupa a vaga, mesmo que o cartão tenha mudado de dia. Contas de data só sobre `YYYY-MM-DD`, sem fuso.
 */
import { addDays, startOfWeek } from "@/lib/cards/calendar";
import type { ContentCard, NewCard } from "@/lib/cards/model";
import type { ContentSeries, ScriptTemplate, WeekPlan, WeekPlanDay } from "./model";

export function planNextWeek({
  series,
  template,
  cards,
  today,
  dayLabel,
}: {
  series: Pick<
    ContentSeries,
    "id" | "name" | "platform" | "template_ref" | "weekdays" | "scheduled_time"
  >;
  /** Texto do modelo da série, pronto ou próprio; `null` sem modelo ou com o modelo apagado. */
  template: Pick<ScriptTemplate, "hook" | "script"> | null;
  cards: readonly ContentCard[];
  /** Hoje no relógio da pessoa (`todayLocal()`). */
  today: string;
  /** "qui 31", no idioma da pessoa: vai no título. */
  dayLabel: (date: string) => string;
}): WeekPlan {
  const start = addDays(startOfWeek(today, 1), 7);
  const weekdays = [...new Set(series.weekdays)].sort((a, b) => a - b);
  const days = weekdays.map((weekday): WeekPlanDay => {
    const date = addDays(start, weekday - 1);
    const existing = cards.find((c) => c.series_id === series.id && c.series_slot === date);
    if (existing) return { date, existing, row: null };
    const row: NewCard = {
      series_id: series.id,
      series_slot: date,
      // sem texto de modelo, o cartão não conta em modelo nenhum
      template_ref: template ? series.template_ref : null,
      title: `${series.name} · ${dayLabel(date)}`,
      platform: series.platform,
      status: "idea",
      scheduled_date: date,
      scheduled_time: series.scheduled_time,
      hook: template?.hook ?? "",
      script: template?.script ?? "",
    };
    return { date, existing: null, row };
  });
  return {
    start,
    end: addDays(start, 6),
    days,
    rows: days.flatMap((d) => (d.row ? [d.row] : [])),
  };
}
