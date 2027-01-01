"use client";

import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  PlusIcon,
  VideoIcon,
} from "@/components/icons";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CalendarMonthGrid } from "@/components/studio/calendar-month-grid";
import { showUrl, useCardUrl } from "@/components/studio/card-url";
import { ConnectButton } from "@/components/studio/connect-button";
import { useCards } from "@/components/studio/cards-provider";
import { ScreenBody } from "@/components/studio/frame";
import { PlatformIcon } from "@/components/studio/platform-icon";
import { ScreenHeader } from "@/components/studio/screen-header";
import { usePlatformFilter } from "@/components/studio/toolbar";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TOUCH_TABS_LIST,
  TOUCH_TABS_TRIGGER,
} from "@/components/ui/tabs";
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
import { useConnected } from "@/lib/cards/use-connected";
import { filterByPlatform, type ContentCard } from "@/lib/cards/model";
import {
  formatLongDate,
  formatTime,
  formatWeekday,
  hourOf,
  localDate,
  monthTitle,
} from "@/lib/ui/format";
import { STAGE_STYLE } from "@/lib/ui/studio-labels";
import { cn } from "@/lib/utils";

type View = "week" | "month";

/* No aplicativo: cabeçalho parado e a grade rola embaixo dele. */
const CALENDAR_ROOT = "desktop:sm:flex desktop:sm:min-h-0 desktop:sm:flex-1 desktop:sm:flex-col";
const CALENDAR_BODY = "desktop:sm:px-4 desktop:sm:py-3";

type Entry = { card: ContentCard; kind: "record" | "publish" };

/** A hora é de publicar: a entrada de gravar nunca mostra hora. */
const timeOf = ({ card, kind }: Entry) => (kind === "publish" ? card.scheduled_time : null);

/** O nome do cartão para quem usa leitor de tela, com a hora quando há. */
function useEntryLabel() {
  const t = useTranslations("studio.cal");
  const locale = useLocale();
  return (entry: Entry) => {
    const title = entry.card.title;
    if (entry.kind === "record") return t("recordChip", { title });
    const at = timeOf(entry);
    if (at === null) return t("publishChip", { title });
    return t("publishChipAt", { title, hour: hourOf(at), time: formatTime(at, locale) });
  };
}

/** Leva a lista do celular até o dia. No computador ela está escondida, e nada acontece. */
function showDay(date: string, { picked = false } = {}) {
  const day = document.getElementById(`day-${date}`);
  if (!day || day.offsetParent === null) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Só quem tocou num dia leva o foco junto; ao abrir a tela, ele fica onde está.
  if (picked) day.focus({ preventScroll: true });
  day.scrollIntoView({ block: "start", behavior: picked && !still ? "smooth" : "auto" });
}

/**
 * Cartão pequeno do calendário: ponto da etapa e título. "Gravar" leva o ícone de vídeo antes do título,
 * para não confundir com a publicação.
 */
function CalendarChip({
  entry,
  fresh,
  onOpen,
  className,
  shortTime,
}: {
  entry: Entry;
  fresh: boolean;
  onOpen: () => void;
  className?: string;
  /** No mês falta largura: "6 PM" em vez de "6:00 PM". */
  shortTime?: boolean;
}) {
  const locale = useLocale();
  const label = useEntryLabel();
  const { card, kind } = entry;
  const record = kind === "record";
  const at = timeOf(entry);
  return (
    <button
      type="button"
      data-card-opener={card.id}
      onClick={onOpen}
      title={card.title}
      aria-label={label(entry)}
      className={cn(
        "flex h-6 w-full min-w-0 items-center gap-1.5 rounded-[6px] bg-secondary px-2 text-left text-xs leading-4 text-foreground transition-colors duration-150 outline-none hover:bg-border focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid max-md:h-11 max-md:text-sm desktop:sm:h-6 desktop:sm:text-xs",
        // Coluna estreita no aplicativo: ícones em cima, título em até duas linhas embaixo.
        "desktop:sm:max-lg:h-auto desktop:sm:max-lg:flex-wrap desktop:sm:max-lg:gap-1 desktop:sm:max-lg:px-1.5 desktop:sm:max-lg:py-1",
        fresh &&
          "animate-in ring-2 ring-primary/60 duration-300 fade-in zoom-in-95 motion-reduce:animate-none",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn("size-1.75 shrink-0 rounded-full", STAGE_STYLE[card.status].dot)}
      />
      {record ? <VideoIcon aria-hidden="true" className="size-3.5 shrink-0" /> : null}
      {at !== null ? (
        <span className="shrink-0 text-muted-foreground tabular-nums">
          {formatTime(at, locale, { short: shortTime })}
        </span>
      ) : null}
      <span className="truncate desktop:sm:max-lg:line-clamp-2 desktop:sm:max-lg:basis-full desktop:sm:max-lg:break-words desktop:sm:max-lg:whitespace-normal">
        {card.title}
      </span>
    </button>
  );
}

/** Na semana há altura de sobra: o cartão mostra a rede e o título em até três linhas. */
function WeekCard({
  entry,
  fresh,
  onOpen,
  className,
}: {
  entry: Entry;
  fresh: boolean;
  onOpen: () => void;
  className?: string;
}) {
  const tToday = useTranslations("studio.today");
  const locale = useLocale();
  const label = useEntryLabel();
  const { card, kind } = entry;
  const record = kind === "record";
  const at = timeOf(entry);
  return (
    <button
      type="button"
      data-card-opener={card.id}
      onClick={onOpen}
      title={card.title}
      aria-label={label(entry)}
      className={cn(
        "flex w-full min-w-0 flex-col gap-1.5 rounded-[8px] bg-secondary p-2 text-left text-foreground transition-colors duration-150 outline-none hover:bg-border focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid",
        fresh &&
          "animate-in ring-2 ring-primary/60 duration-300 fade-in zoom-in-95 motion-reduce:animate-none",
        className,
      )}
    >
      <span className="flex flex-wrap items-center gap-1.5">
        <span
          aria-hidden="true"
          className={cn("size-1.75 shrink-0 rounded-full", STAGE_STYLE[card.status].dot)}
        />
        <PlatformIcon platform={card.platform} className="size-3.5 shrink-0" />
        {record ? (
          <span className="flex items-center gap-1 text-xs leading-4 text-muted-foreground">
            <VideoIcon aria-hidden="true" className="size-3.5 shrink-0" />
            {tToday("tagRecord")}
          </span>
        ) : null}
        {at !== null ? (
          <span className="ml-auto text-xs leading-4 whitespace-nowrap text-muted-foreground tabular-nums">
            {formatTime(at, locale)}
          </span>
        ) : null}
      </span>
      <span className="line-clamp-3 text-[13px] leading-[18px] font-medium wrap-anywhere">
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
  const pathname = usePathname();
  const params = useSearchParams();
  const { cards, state, freshIds, refresh } = useCards();
  const { open } = useCardUrl();
  const connected = useConnected();
  const { selected } = usePlatformFilter();
  const today = useMemo(() => todayLocal(), []);

  const view: View = params.get("view") === "month" ? "month" : "week";
  const rawD = params.get("d");
  const anchor = isDateString(rawD) ? rawD : today;

  function go(next: { view?: View; d?: string }) {
    const q = new URLSearchParams(params.toString());
    q.set("view", next.view ?? view);
    q.set("d", next.d ?? anchor);
    showUrl(`${pathname}?${q.toString()}`, { replace: true });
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

  const [picked, setPicked] = useState<string | null>(null);
  /** Dia de outro mês: só existe na lista depois que o mês dele abre. */
  const pending = useRef<string | null>(null);
  const ready = state !== "loading" && state !== "error";

  // A semana abre em hoje; na segunda não há o que rolar.
  const weekEmpty = view === "week" && days.every((d) => entriesOn(d).length === 0);
  // Semana vazia fica no alto: rolar até hoje escondia o aviso e o "Conectar ao Claude" no celular.
  const scrollToToday = useEffectEvent(() => {
    if (!weekEmpty) showDay(today);
  });
  useEffect(() => {
    if (ready && view === "week" && days.includes(today) && days[0] !== today) scrollToToday();
  }, [ready, view, days, today]);

  useEffect(() => {
    if (!pending.current) return;
    showDay(pending.current, { picked: true });
    pending.current = null;
  }, [anchor]);

  function pickDay(d: string) {
    if (entriesOn(d).length === 0) {
      open("new", { date: d });
      return;
    }
    setPicked(d);
    if (isSameMonth(d, anchor)) showDay(d, { picked: true });
    else {
      pending.current = d;
      go({ d });
    }
  }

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
              className={cn(
                "group-data-horizontal/tabs:h-9 desktop:sm:group-data-horizontal/tabs:h-8!",
                TOUCH_TABS_LIST,
              )}
            >
              <TabsTrigger value="week" className={cn("px-3", TOUCH_TABS_TRIGGER)}>
                {t("cal.week")}
              </TabsTrigger>
              <TabsTrigger value="month" className={cn("px-3", TOUCH_TABS_TRIGGER)}>
                {t("cal.month")}
              </TabsTrigger>
            </TabsList>
          </Tabs>
          <Button
            variant="secondary"
            className="max-md:h-11"
            onClick={() => {
              go({ d: today });
              // Já na semana de hoje, o endereço não muda e o efeito não roda de novo.
              if (view === "week" && days.includes(today)) showDay(today);
            }}
          >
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
  const chips = (list: Entry[], className?: string) =>
    list.map((c) => (
      <CalendarChip
        key={`${c.kind}:${c.card.id}`}
        entry={c}
        fresh={freshIds.has(c.card.id)}
        onOpen={() => open(c.card.id)}
        className={className}
        shortTime={view === "month"}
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
            {t(connected === false ? "cal.emptyWeekConnect" : "cal.emptyWeek")}
            {connected ? (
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
            ) : (
              <ConnectButton connected={connected} />
            )}
          </div>
        ) : null}

        {view === "month" ? (
          <CalendarMonthGrid
            weeks={weeks}
            anchor={anchor}
            today={today}
            picked={picked}
            cardsOn={(d) => [...new Set(entriesOn(d).map((e) => e.card))]}
            onPick={pickDay}
          />
        ) : null}

        <ul className="divide-y md:hidden desktop:sm:hidden">
          {listDays.map((d) => {
            const list = entriesOn(d);
            // Na semana o dia de hoje é um bloco; no mês a grade já o marca.
            const block = view === "week" && d === today;
            return (
              <li
                key={d}
                id={`day-${d}`}
                tabIndex={-1}
                className={cn(
                  "scroll-mt-20 py-3 outline-none",
                  block && "-mx-2 rounded-xl bg-accent/60 px-2",
                )}
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "text-sm font-medium",
                      d === today && "text-link",
                      block && "font-semibold text-accent-foreground",
                    )}
                  >
                    {formatLongDate(d, locale)}
                  </span>
                  {addButton(d, "size-11")}
                </div>
                {list.length === 0 ? (
                  <p className="text-[13px] text-muted-foreground">{t("cal.nothing")}</p>
                ) : (
                  <div className="grid gap-1.5">{chips(list, block ? "bg-card" : undefined)}</div>
                )}
              </li>
            );
          })}
          {monthEmpty ? (
            <li className="py-3 text-sm text-muted-foreground">{t("cal.emptyMonth")}</li>
          ) : null}
        </ul>

        <div className="hidden md:block desktop:sm:block">
          <div
            className={cn(
              "grid grid-cols-[repeat(7,minmax(0,1fr))] border-b text-xs text-muted-foreground",
              view === "month" && "pb-2",
            )}
          >
            {(view === "week" ? days : weeks[0]!).map((d) => (
              <span
                key={d}
                className={cn(
                  "flex items-center gap-1.5 px-2",
                  view === "week" && "py-1.5",
                  view === "week" &&
                    d === today &&
                    "rounded-t-xl bg-accent/60 font-semibold text-accent-foreground",
                )}
              >
                {formatWeekday(d, locale).replace(/\.$/, "")}
                {view === "week" ? <DayNumber date={d} today={today} /> : null}
              </span>
            ))}
          </div>
          {view === "week" ? (
            <div className="grid min-h-[520px] grid-cols-[repeat(7,minmax(0,1fr))]">
              {days.map((d) => (
                <div
                  key={d}
                  className={cn(
                    "group flex min-w-0 flex-col gap-1.5 px-1 py-2",
                    d === today && "rounded-b-xl bg-accent/60",
                  )}
                >
                  {entriesOn(d).map((c) => (
                    <WeekCard
                      key={`${c.kind}:${c.card.id}`}
                      entry={c}
                      fresh={freshIds.has(c.card.id)}
                      onOpen={() => open(c.card.id)}
                      className={d === today ? "bg-card" : undefined}
                    />
                  ))}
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
