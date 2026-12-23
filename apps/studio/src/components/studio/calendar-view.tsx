"use client";

import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  PlusIcon,
  VideoIcon,
} from "@/components/icons";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { toast } from "sonner";
import { useCardUrl } from "@/components/studio/card-url";
import { useCards } from "@/components/studio/cards-provider";
import { ScreenBody } from "@/components/studio/frame";
import { ScreenHeader } from "@/components/studio/screen-header";
import { usePlatformFilter } from "@/components/studio/toolbar";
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
  todayLocal,
  weekDays,
} from "@/lib/cards/calendar";
import { filterByPlatform, type ContentCard } from "@/lib/cards/model";
import { formatLongDate, formatWeekday, localDate, monthTitle } from "@/lib/ui/format";
import { STAGE_STYLE } from "@/lib/ui/studio-labels";
import { cn } from "@/lib/utils";

type View = "week" | "month";

/* No aplicativo: cabeçalho parado e a grade rola embaixo dele. */
const CALENDAR_ROOT = "desktop:sm:flex desktop:sm:min-h-0 desktop:sm:flex-1 desktop:sm:flex-col";
const CALENDAR_BODY = "desktop:sm:px-4 desktop:sm:py-3";

type Entry = { card: ContentCard; kind: "record" | "publish" };

/**
 * Cartão pequeno do calendário: ponto da etapa e título. "Gravar" leva o ícone de vídeo antes do título,
 * para não confundir com a publicação.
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
      data-card-opener={card.id}
      onClick={onOpen}
      title={card.title}
      aria-label={t(record ? "recordChip" : "publishChip", { title: card.title })}
      className={cn(
        "flex h-6 w-full min-w-0 items-center gap-1.5 rounded-[6px] bg-secondary px-2 text-left text-xs leading-4 text-foreground transition-colors duration-150 outline-none hover:bg-border focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid max-md:h-11 max-md:text-sm desktop:sm:h-6 desktop:sm:text-xs",
        // Coluna estreita no aplicativo: ícones em cima, título em até duas linhas embaixo.
        "desktop:sm:max-lg:h-auto desktop:sm:max-lg:flex-wrap desktop:sm:max-lg:gap-1 desktop:sm:max-lg:px-1.5 desktop:sm:max-lg:py-1",
        fresh &&
          "animate-in ring-2 ring-primary/60 duration-300 fade-in zoom-in-95 motion-reduce:animate-none",
      )}
    >
      <span
        aria-hidden="true"
        className={cn("size-1.75 shrink-0 rounded-full", STAGE_STYLE[card.status].dot)}
      />
      {record ? <VideoIcon aria-hidden="true" className="size-3.5 shrink-0" /> : null}
      <span className="truncate desktop:sm:max-lg:line-clamp-2 desktop:sm:max-lg:basis-full desktop:sm:max-lg:break-words desktop:sm:max-lg:whitespace-normal">
        {card.title}
      </span>
    </button>
  );
}

/** Número do dia; hoje num círculo roxo. */
function DayNumber({ date, today, muted }: { date: string; today: string; muted?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex size-6.5 items-center justify-center rounded-full text-[13px] tabular-nums",
        muted && "text-muted-foreground",
        date === today && "bg-primary font-medium text-primary-foreground",
      )}
    >
      {localDate(date).getDate()}
    </span>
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
  const title = monthTitle(anchor, locale);

  const header = (
    <ScreenHeader
      title={
        <span aria-live="polite">
          {title.month} <span className="font-normal text-muted-foreground">{title.year}</span>
        </span>
      }
      lead={
        <>
          <Button variant="ghost" size="icon" aria-label={t("cal.prev")} onClick={() => step(-1)}>
            <ChevronLeftIcon aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon" aria-label={t("cal.next")} onClick={() => step(1)}>
            <ChevronRightIcon aria-hidden="true" />
          </Button>
        </>
      }
      switcher={
        <>
          <Tabs value={view} onValueChange={(v) => go({ view: v === "month" ? "month" : "week" })}>
            <TabsList
              aria-label={t("cal.view")}
              className="group-data-horizontal/tabs:h-9 max-md:group-data-horizontal/tabs:h-13 desktop:sm:group-data-horizontal/tabs:h-8!"
            >
              <TabsTrigger value="week" className="px-3">
                {t("cal.week")}
              </TabsTrigger>
              <TabsTrigger value="month" className="px-3">
                {t("cal.month")}
              </TabsTrigger>
            </TabsList>
          </Tabs>
          <Button variant="secondary" onClick={() => go({ d: today })}>
            {t("cal.today")}
          </Button>
        </>
      }
    />
  );

  if (state === "loading") {
    return (
      <div aria-busy="true" className={CALENDAR_ROOT}>
        {header}
        <ScreenBody className={CALENDAR_BODY}>
          <Skeleton className="h-[420px] w-full rounded-xl" />
        </ScreenBody>
      </div>
    );
  }
  if (state === "error") {
    return (
      <>
        {header}
        <ScreenBody className={CALENDAR_BODY}>
          <Alert variant="destructive" className="max-w-xl">
            <AlertDescription className="flex flex-wrap items-center gap-3">
              {t("board.loadError")}
              <Button variant="outline" size="sm" onClick={() => void refresh()}>
                {t("board.retry")}
              </Button>
            </AlertDescription>
          </Alert>
        </ScreenBody>
      </>
    );
  }

  const monthEmpty =
    view === "month" &&
    !weeks.flat().some((d) => isSameMonth(d, anchor) && entriesOn(d).length > 0);
  const weekEmpty = view === "week" && days.every((d) => entriesOn(d).length === 0);
  const prompt = t("board.examplePrompt");

  const addButton = (d: string, className: string) => (
    <Button
      variant="ghost"
      size="icon-xs"
      className={cn("text-muted-foreground", className)}
      aria-label={t("cal.addOn", { date: formatLongDate(d, locale) })}
      onClick={() => open("new", { date: d })}
    >
      <PlusIcon aria-hidden="true" />
    </Button>
  );
  const onHover =
    "opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100";
  const chips = (list: Entry[]) =>
    list.map((c) => (
      <CalendarChip
        key={`${c.kind}:${c.card.id}`}
        entry={c}
        fresh={freshIds.has(c.card.id)}
        onOpen={() => open(c.card.id)}
      />
    ));
  // Celular: semana e mês viram uma lista; no mês, só os dias com cartões.
  const listDays =
    view === "week"
      ? days
      : weeks.flat().filter((d) => isSameMonth(d, anchor) && entriesOn(d).length);

  return (
    <div className={CALENDAR_ROOT}>
      {header}

      <ScreenBody className={CALENDAR_BODY}>
        {weekEmpty ? (
          <div className="mb-4 flex flex-wrap items-center gap-3 text-[15px] text-muted-foreground">
            {t("cal.emptyWeek")}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                void navigator.clipboard?.writeText(prompt).then(() => toast(t("board.copied")));
              }}
            >
              <CopyIcon aria-hidden="true" data-icon="inline-start" />
              {t("board.copyPrompt")}
            </Button>
          </div>
        ) : null}

        <ul className="divide-y md:hidden desktop:sm:hidden">
          {listDays.map((d) => {
            const list = entriesOn(d);
            return (
              <li key={d} className="py-3">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className={cn("text-sm font-medium", d === today && "text-link")}>
                    {formatLongDate(d, locale)}
                  </span>
                  {addButton(d, "size-11")}
                </div>
                {list.length === 0 ? (
                  <p className="text-[13px] text-muted-foreground">{t("cal.nothing")}</p>
                ) : (
                  <div className="grid gap-1.5">{chips(list)}</div>
                )}
              </li>
            );
          })}
          {monthEmpty ? (
            <li className="py-3 text-sm text-muted-foreground">{t("cal.emptyMonth")}</li>
          ) : null}
        </ul>

        <div className="hidden md:block desktop:sm:block">
          <div className="grid grid-cols-[repeat(7,minmax(0,1fr))] border-b pb-2 text-xs text-muted-foreground">
            {(view === "week" ? days : weeks[0]!).map((d) => (
              <span key={d} className="flex items-center gap-1.5 px-2">
                {formatWeekday(d, locale).replace(/\.$/, "")}
                {view === "week" ? <DayNumber date={d} today={today} /> : null}
              </span>
            ))}
          </div>
          {view === "week" ? (
            <div className="grid min-h-[420px] grid-cols-[repeat(7,minmax(0,1fr))]">
              {days.map((d) => (
                <div key={d} className="group flex min-w-0 flex-col gap-[3px] px-1 py-2">
                  {chips(entriesOn(d))}
                  {addButton(d, cn("self-center", onHover))}
                </div>
              ))}
            </div>
          ) : (
            <div className="divide-y">
              {weeks.map((week) => (
                <div key={week[0]} className="grid grid-cols-[repeat(7,minmax(0,1fr))]">
                  {week.map((d) => {
                    const list = entriesOn(d);
                    return (
                      <div key={d} className="group min-h-35 min-w-0 px-1 py-2">
                        <div className="mb-1 flex items-center justify-between">
                          <DayNumber date={d} today={today} muted={!isSameMonth(d, anchor)} />
                          {addButton(d, onHover)}
                        </div>
                        <div className="grid grid-cols-[minmax(0,1fr)] gap-[3px]">
                          {chips(list.slice(0, 3))}
                          {list.length > 3 ? (
                            <Popover>
                              <PopoverTrigger asChild>
                                <Button variant="ghost" size="xs" className="justify-start">
                                  {t("cal.more", { count: list.length - 3 })}
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent className="grid w-64 gap-1.5">
                                <p className="text-sm font-medium">{formatLongDate(d, locale)}</p>
                                {chips(list)}
                              </PopoverContent>
                            </Popover>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        {undated.length > 0 ? (
          <section className="mt-6" aria-label={t("cal.noDate")}>
            <h2 className="mb-2 text-sm font-medium text-muted-foreground">
              {t("cal.noDate")} · {undated.length}
            </h2>
            <div className="grid gap-1.5 md:grid-cols-4 desktop:sm:grid-cols-4">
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
      </ScreenBody>
    </div>
  );
}
