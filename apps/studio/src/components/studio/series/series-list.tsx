"use client";

import { useLocale, useTranslations } from "next-intl";
import { CheckIcon, LayersDuotoneIcon, MoreIcon, TrashIcon } from "@/components/icons";
import { useCards } from "@/components/studio/cards-provider";
import { PlatformIcon } from "@/components/studio/platform-icon";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { addDays } from "@/lib/cards/calendar";
import { parseTemplateRef, type ContentSeries, type ScriptTemplate } from "@/lib/series/model";
import { formatTime, formatWeekday, upperFirst } from "@/lib/ui/format";
import { useTemplateLookup } from "./templates";
import { useWeekPlan } from "./week-dialog";

export const seriesMenuId = (id: string) => `series-menu-${id}`;

export function SeriesList({
  series,
  templates,
  templatesReady,
  onNew,
  onEdit,
  onDelete,
  onWeek,
}: {
  series: readonly ContentSeries[];
  templates: readonly ScriptTemplate[];
  templatesReady: boolean;
  onNew: (opener: HTMLElement) => void;
  onEdit: (row: ContentSeries) => void;
  onDelete: (row: ContentSeries) => void;
  onWeek: (row: ContentSeries, opener: HTMLElement) => void;
}) {
  const t = useTranslations("studio.series");
  const locale = useLocale();
  const { cards, state: cardsState } = useCards();
  const lookup = useTemplateLookup(templates);
  const plan = useWeekPlan();

  if (series.length === 0)
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia className="size-16 rounded-full bg-accent text-accent-foreground">
            <LayersDuotoneIcon aria-hidden="true" className="size-8" />
          </EmptyMedia>
          <EmptyTitle className="text-[17px] font-semibold">{t("emptyTitle")}</EmptyTitle>
          <EmptyDescription>{t("text")}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button size="xl" onClick={(e) => onNew(e.currentTarget)}>
            {t("emptyAction")}
          </Button>
        </EmptyContent>
      </Empty>
    );

  const list = new Intl.ListFormat(locale, { type: "conjunction" });

  return (
    <>
      <p className="mb-6 max-w-md text-[15px] leading-6 text-muted-foreground">{t("text")}</p>
      <ul className="flex flex-col gap-3">
        {series.map((row) => {
          const days = [...row.weekdays]
            .sort((a, b) => a - b)
            // 1º de janeiro de 2024 foi uma segunda
            .map((w) => formatWeekday(addDays("2024-01-01", w - 1), locale).replace(/\.$/, ""));
          const when = `${upperFirst(list.format(days), locale)}, ${
            row.scheduled_time ? formatTime(row.scheduled_time, locale) : t("noTime")
          }`;
          const ref = parseTemplateRef(row.template_ref);
          const template = lookup(row.template_ref);
          // a prévia e o "já criada" só valem com os cartões (e o modelo próprio) já carregados
          const known = cardsState === "ready" && (ref?.kind !== "own" || templatesReady);
          const done = known && plan(row, template, cards).rows.length === 0;
          const templateLine = !row.template_ref
            ? t("noTemplate")
            : template
              ? t("templateName", { name: template.name })
              : known
                ? t("templateGone")
                : null;
          return (
            <li
              key={row.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-3 rounded-xl border bg-card p-4"
            >
              <div className="min-w-0 flex-1">
                <h2 className="flex min-w-0 items-center gap-2 text-[15px] leading-6 font-semibold">
                  <PlatformIcon platform={row.platform} className="size-[18px] shrink-0" />
                  <span className="min-w-0 wrap-anywhere">{row.name}</span>
                </h2>
                <p className="mt-1.5 text-[13px] leading-[18px] text-muted-foreground">{when}</p>
                {templateLine ? (
                  <p className="text-[13px] leading-[18px] wrap-anywhere text-muted-foreground">
                    {templateLine}
                  </p>
                ) : null}
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    id={seriesMenuId(row.id)}
                    variant="ghost"
                    size="icon"
                    className="-mr-1.5 self-start max-md:size-11 md:order-last md:self-center"
                    aria-label={t("menu", { name: row.name })}
                  >
                    <MoreIcon aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuItem onSelect={() => onEdit(row)}>{t("edit")}</DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" onSelect={() => onDelete(row)}>
                    <TrashIcon aria-hidden="true" />
                    {t("delete")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <div className="w-full md:w-auto">
                {done ? (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <CheckIcon aria-hidden="true" className="size-4" />
                    {t("weekDone")}
                  </p>
                ) : (
                  <Button
                    variant="secondary"
                    size="xl"
                    className="w-full bg-accent text-sm text-accent-foreground hover:bg-accent/80 md:h-9 md:w-auto md:px-3"
                    disabled={!known}
                    onClick={(e) => onWeek(row, e.currentTarget)}
                  >
                    {t("week")}
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
