"use client";

import { useLocale, useTranslations } from "next-intl";
import { isSameMonth } from "@/lib/cards/calendar";
import type { ContentCard } from "@/lib/cards/model";
import { formatLongDate, formatWeekday, localDate } from "@/lib/ui/format";
import { STAGE_STYLE } from "@/lib/ui/studio-labels";
import { cn } from "@/lib/utils";

/** Mês no celular: os dias cheios e vazios num olhar. Os títulos ficam na lista abaixo. */
export function CalendarMonthGrid({
  weeks,
  anchor,
  today,
  picked,
  cardsOn,
  onPick,
}: {
  weeks: string[][];
  anchor: string;
  today: string;
  picked: string | null;
  cardsOn: (date: string) => ContentCard[];
  onPick: (date: string) => void;
}) {
  const t = useTranslations("studio.cal");
  const locale = useLocale();
  return (
    <div className="mb-1 border-b pb-2 md:hidden desktop:sm:hidden">
      <div
        aria-hidden="true"
        className="grid grid-cols-7 text-center text-xs text-muted-foreground"
      >
        {weeks[0]!.map((d) => (
          <span key={d}>{formatWeekday(d, locale).replace(/\.$/, "")}</span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7">
        {weeks.flat().map((d) => {
          const cards = cardsOn(d);
          return (
            <button
              key={d}
              type="button"
              aria-label={t("dayCount", { date: formatLongDate(d, locale), count: cards.length })}
              aria-current={d === today ? "date" : undefined}
              onClick={() => onPick(d)}
              className="flex h-12 flex-col items-center gap-0.5 rounded-sm pt-1 outline-none focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid"
            >
              <span
                className={cn(
                  "flex size-7 items-center justify-center rounded-full text-sm tabular-nums",
                  !isSameMonth(d, anchor) && "text-muted-foreground",
                  d === picked && "bg-accent font-medium text-accent-foreground",
                  d === today && "bg-primary font-medium text-primary-foreground",
                )}
              >
                {localDate(d).getDate()}
              </span>
              <span aria-hidden="true" className="flex h-1.5 gap-[3px]">
                {cards.slice(0, 3).map((card) => (
                  <span
                    key={card.id}
                    className={cn("size-1.5 rounded-full", STAGE_STYLE[card.status].dot)}
                  />
                ))}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
