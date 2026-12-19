"use client";

import { ChevronLeft, ChevronRight, Copy, Plus, Video } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { toast } from "sonner";
import { useCardUrl } from "@/components/studio/card-url";
import { useCards } from "@/components/studio/cards-provider";
import { usePlatformFilter } from "@/components/studio/toolbar";
import { DinoMascot } from "@/components/brand/dino-mascot";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  addDays,
  addMonths,
  cardsByDate,
  isDateString,
  isSameMonth,
  monthGrid,
  recordsByDate,
  startOfMonth,
  todayLocal,
  weekDays,
} from "@/lib/cards/calendar";
import { filterByPlatform, type ContentCard } from "@/lib/cards/model";
import {
  formatLongDate,
  formatMonthYear,
  formatRange,
  formatWeekday,
  localDate,
} from "@/lib/ui/format";
import { PLATFORM_STYLE, STAGE_STYLE } from "@/lib/ui/studio-labels";
import { cn } from "@/lib/utils";

type View = "week" | "month";

type Entry = { card: ContentCard; kind: "record" | "publish" };

/**
 * Cartão pequeno do calendário. "Publicar": bolinha da rede + título, na cor da etapa.
 * "Gravar": contorno tracejado com ícone de câmera, para não confundir com a publicação.
 */
function CalendarChip({
  entry,
  fresh,
  onOpen,
}: {
  entry: Entry;
  fresh: boolean;
  onOpen: () => void;
}) {
  const t = useTranslations("studio.cal");
  const { card, kind } = entry;
  const record = kind === "record";
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={t(record ? "recordChip" : "publishChip", { title: card.title })}
      className={cn(
        "flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs leading-4 font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        record
          ? "border border-dashed border-primary/50 bg-primary/5 text-foreground"
          : STAGE_STYLE[card.status].badge,
        fresh &&
          "animate-in ring-2 ring-primary/60 duration-300 fade-in zoom-in-95 motion-reduce:animate-none",
      )}
    >
      {record ? (
        <Video aria-hidden="true" className="size-3 shrink-0 text-primary" />
      ) : (
        <span
          aria-hidden="true"
          className={cn("size-2 shrink-0 rounded-full", PLATFORM_STYLE[card.platform].dot)}
        />
      )}
      <span className="line-clamp-2 break-words">{card.title}</span>
    </button>
  );
}

/** Legenda dos dois tipos de marca do calendário. */
function Legend() {
  const t = useTranslations("studio");
  return (
    <div
      role="group"
      aria-label={t("cal.legend")}
      className="flex items-center gap-3 text-xs text-muted-foreground"
    >
      <span className="inline-flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className="inline-block h-3 w-5 rounded-sm border border-dashed border-primary/50 bg-primary/5"
        />
        {t("today.tagRecord")}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="inline-block h-3 w-5 rounded-sm bg-stage-idea" />
        {t("today.tagPublish")}
      </span>
    </div>
  );
}

export function CalendarView() {
  const t = useTranslations("studio");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { cards, state, freshIds, refresh } = useCards();
  const { open } = useCardUrl();
  const { selected } = usePlatformFilter();
  const today = useMemo(() => todayLocal(), []);

  const view: View = params.get("view") === "month" ? "month" : "week";
  const rawD = params.get("d");
  const anchor = isDateString(rawD) ? rawD : today;

  function go(next: { view?: View; d?: string }) {
    const q = new URLSearchParams(params.toString());
    q.set("view", next.view ?? view);
    q.set("d", next.d ?? anchor);
    router.replace(`${pathname}?${q.toString()}`, { scroll: false });
  }
  const step = (dir: -1 | 1) =>
    go({ d: view === "week" ? addDays(anchor, 7 * dir) : addMonths(anchor, dir) });

  const visible = useMemo(() => filterByPlatform(cards, selected), [cards, selected]);
  const byDate = useMemo(() => cardsByDate(visible), [visible]);
  const recByDate = useMemo(() => recordsByDate(visible), [visible]);
  /** O que acontece num dia: gravações primeiro, depois publicações. */
  const entriesOn = (d: string): Entry[] => [
    ...(recByDate.get(d) ?? []).map((card): Entry => ({ card, kind: "record" })),
    ...(byDate.get(d) ?? []).map((card): Entry => ({ card, kind: "publish" })),
  ];
  const undated = useMemo(
    () => visible.filter((c) => c.scheduled_date === null && c.record_date === null),
    [visible],
  );

  const days = useMemo(() => weekDays(anchor), [anchor]);
  const weeks = useMemo(() => monthGrid(anchor), [anchor]);
  const periodLabel =
    view === "week"
      ? formatRange(days[0]!, days[6]!, locale)
      : formatMonthYear(startOfMonth(anchor), locale);

  const toolbar = (
    <div className="mb-5 flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="icon" aria-label={t("cal.prev")} onClick={() => step(-1)}>
          <ChevronLeft aria-hidden="true" />
        </Button>
        <Button variant="ghost" onClick={() => go({ d: today })}>
          {t("cal.today")}
        </Button>
        <Button variant="ghost" size="icon" aria-label={t("cal.next")} onClick={() => step(1)}>
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
      <h2 className="order-last w-full font-sans text-base font-semibold sm:order-none sm:w-auto sm:min-w-0 sm:flex-1 sm:text-lg">
        {periodLabel}
      </h2>
      <Legend />
      <Tabs
        className="ml-auto sm:ml-0"
        value={view}
        onValueChange={(v) => go({ view: v === "month" ? "month" : "week" })}
      >
        <TabsList aria-label={t("cal.view")}>
          <TabsTrigger value="week">{t("cal.week")}</TabsTrigger>
          <TabsTrigger value="month">{t("cal.month")}</TabsTrigger>
        </TabsList>
      </Tabs>
    </div>
  );

  if (state === "loading") {
    return (
      <div aria-busy="true">
        {toolbar}
        <Skeleton className="h-[420px] w-full rounded-lg" />
      </div>
    );
  }
  if (state === "error") {
    return (
      <Alert variant="destructive" className="max-w-xl">
        <AlertDescription className="flex flex-wrap items-center gap-3">
          {t("board.loadError")}
          <Button variant="outline" size="sm" onClick={() => void refresh()}>
            {t("board.retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  const monthEmpty =
    view === "month" &&
    !weeks.flat().some((d) => isSameMonth(d, anchor) && entriesOn(d).length > 0);
  const weekEmpty = view === "week" && days.every((d) => entriesOn(d).length === 0);
  const prompt = t("board.examplePrompt");

  return (
    <div>
      {toolbar}

      {weekEmpty ? (
        <Alert className="mb-5">
          <DinoMascot pose="empty" decorative className="size-16" sizes="64px" />
          <AlertDescription className="flex flex-wrap items-center gap-3">
            {t("cal.emptyWeek")}
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void navigator.clipboard?.writeText(prompt).then(() => toast(t("board.copied")));
              }}
            >
              <Copy aria-hidden="true" data-icon="inline-start" />
              {t("board.copyPrompt")}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {view === "week" ? (
        <>
          {/* Celular: agenda em lista. */}
          <ul className="grid gap-3 md:hidden">
            {days.map((d) => {
              const list = entriesOn(d);
              return (
                <li
                  key={d}
                  className={cn("rounded-lg border p-3", d === today && "border-primary/60")}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm font-medium">{formatLongDate(d, locale)}</span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t("cal.addOn", { date: formatLongDate(d, locale) })}
                      onClick={() => open("new", { date: d })}
                    >
                      <Plus aria-hidden="true" />
                    </Button>
                  </div>
                  {list.length === 0 ? (
                    <p className="text-xs text-muted-foreground">{t("cal.nothing")}</p>
                  ) : (
                    <div className="grid gap-1.5">
                      {list.map((c) => (
                        <CalendarChip
                          key={`${c.kind}:${c.card.id}`}
                          entry={c}
                          fresh={freshIds.has(c.card.id)}
                          onOpen={() => open(c.card.id)}
                        />
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {/* Telas maiores: 7 colunas. */}
          <div className="hidden min-h-[420px] grid-cols-7 gap-2 md:grid">
            {days.map((d) => {
              const list = entriesOn(d);
              const isToday = d === today;
              return (
                <div
                  key={d}
                  className="group flex min-w-0 flex-col rounded-lg border bg-card/40 p-2"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="capitalize">{formatWeekday(d, locale)}</span>
                      <span
                        className={cn(
                          "inline-flex size-6 items-center justify-center rounded-full text-sm font-medium text-foreground",
                          isToday && "bg-primary text-primary-foreground",
                        )}
                      >
                        {localDate(d).getDate()}
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
                      aria-label={t("cal.addOn", { date: formatLongDate(d, locale) })}
                      onClick={() => open("new", { date: d })}
                    >
                      <Plus aria-hidden="true" />
                    </Button>
                  </div>
                  <div className="grid content-start gap-1.5">
                    {list.map((c) => (
                      <CalendarChip
                        key={`${c.kind}:${c.card.id}`}
                        entry={c}
                        fresh={freshIds.has(c.card.id)}
                        onOpen={() => open(c.card.id)}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <>
          {/* Celular: o mês vira agenda em lista, só com os dias que têm cartões. */}
          <ul className="grid gap-3 sm:hidden">
            {weeks
              .flat()
              .filter((d) => isSameMonth(d, anchor) && entriesOn(d).length > 0)
              .map((d) => (
                <li
                  key={d}
                  className={cn("rounded-lg border p-3", d === today && "border-primary/60")}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm font-medium">{formatLongDate(d, locale)}</span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t("cal.addOn", { date: formatLongDate(d, locale) })}
                      onClick={() => open("new", { date: d })}
                    >
                      <Plus aria-hidden="true" />
                    </Button>
                  </div>
                  <div className="grid gap-1.5">
                    {entriesOn(d).map((c) => (
                      <CalendarChip
                        key={`${c.kind}:${c.card.id}`}
                        entry={c}
                        fresh={freshIds.has(c.card.id)}
                        onOpen={() => open(c.card.id)}
                      />
                    ))}
                  </div>
                </li>
              ))}
            {monthEmpty ? (
              <li className="text-sm text-muted-foreground">{t("cal.emptyMonth")}</li>
            ) : null}
          </ul>
          <div className="hidden overflow-x-auto sm:block">
            <div className="min-w-[640px]">
              <div className="grid grid-cols-7 gap-px px-1 pb-1 text-xs text-muted-foreground">
                {weeks[0]!.map((d) => (
                  <span key={d} className="px-1 capitalize">
                    {formatWeekday(d, locale)}
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border bg-border">
                {weeks.flat().map((d) => {
                  const list = entriesOn(d);
                  const inMonth = isSameMonth(d, anchor);
                  const isToday = d === today;
                  return (
                    <div
                      key={d}
                      className={cn(
                        "group min-h-28 min-w-0 bg-background p-1.5",
                        !inMonth && "bg-muted/30",
                      )}
                    >
                      <div className="mb-1 flex items-center justify-between">
                        <span
                          className={cn(
                            "inline-flex size-6 items-center justify-center rounded-full text-xs",
                            !inMonth && "text-muted-foreground",
                            isToday && "bg-primary font-medium text-primary-foreground",
                          )}
                        >
                          {localDate(d).getDate()}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          className="opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
                          aria-label={t("cal.addOn", { date: formatLongDate(d, locale) })}
                          onClick={() => open("new", { date: d })}
                        >
                          <Plus aria-hidden="true" />
                        </Button>
                      </div>
                      <div className="grid gap-1">
                        {list.slice(0, 3).map((c) => (
                          <CalendarChip
                            key={`${c.kind}:${c.card.id}`}
                            entry={c}
                            fresh={freshIds.has(c.card.id)}
                            onOpen={() => open(c.card.id)}
                          />
                        ))}
                        {list.length > 3 ? (
                          <Popover>
                            <PopoverTrigger asChild>
                              <Button variant="ghost" size="xs" className="justify-start">
                                {t("cal.more", { count: list.length - 3 })}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="grid w-64 gap-1.5">
                              <p className="text-sm font-medium">{formatLongDate(d, locale)}</p>
                              {list.map((c) => (
                                <CalendarChip
                                  key={`${c.kind}:${c.card.id}`}
                                  entry={c}
                                  fresh={false}
                                  onOpen={() => open(c.card.id)}
                                />
                              ))}
                            </PopoverContent>
                          </Popover>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}

      {undated.length > 0 ? (
        <section className="mt-6" aria-label={t("cal.noDate")}>
          <h3 className="mb-2 text-sm font-medium text-muted-foreground">
            {t("cal.noDate")} · {undated.length}
          </h3>
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
            {undated.map((c) => (
              <CalendarChip
                key={c.id}
                entry={{ card: c, kind: "publish" }}
                fresh={freshIds.has(c.id)}
                onOpen={() => open(c.id)}
              />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
