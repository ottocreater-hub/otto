"use client";

import { CalendarIcon, CheckIcon, ChevronDownIcon, PlusIcon } from "@/components/icons";
import { useLocale, useTranslations } from "next-intl";
import { useId, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { DinoMascot } from "@/components/brand/dino-mascot";
import { FirstSteps } from "@/components/onboarding/first-steps";
import { useCardUrl } from "@/components/studio/card-url";
import { useCards } from "@/components/studio/cards-provider";
import { FRAME_BAR, FRAME_TITLE, ScreenBody } from "@/components/studio/frame";
import { PlatformIcon } from "@/components/studio/platform-icon";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { addDays, isDateString, todayLocal } from "@/lib/cards/calendar";
import type { CardStatus } from "@/lib/cards/model";
import { reschedule } from "@/lib/cards/reschedule";
import { buildToday, type TodayItem } from "@/lib/cards/today";
import { formatLongDate, formatShortDate } from "@/lib/ui/format";
import { cn } from "@/lib/utils";

/** Atrasados visíveis antes de "Ver mais". */
const OVERDUE_SHOWN = 3;
/** No celular a área de toque tem pelo menos 44 px. */
const LINK = "px-0 max-sm:min-h-11";

const itemKey = (item: TodayItem) => `${item.card.id}:${item.tag}`;

/** Remarca uma ou várias tarefas e avisa, com "Desfazer" e a contagem do que falhou. */
function useReschedule() {
  const t = useTranslations("studio.today");
  const tCard = useTranslations("studio.card");
  const locale = useLocale();
  const { update } = useCards();

  return async function run(items: readonly TodayItem[], date: string, all = false) {
    const result = await reschedule(items, date, update);
    if (result.failed > 0) toast.error(t("bringAllError", { count: result.failed }));
    const first = items[0];
    if (result.moved === 0 || !first) return;
    const message = all
      ? t("broughtAll", { count: result.moved })
      : t("rescheduled", {
          title: first.card.title || tCard("noTitle"),
          // "23 de dez." já termina em ponto: a frase põe o dela.
          date: formatShortDate(date, locale, todayLocal()).replace(/\.$/, ""),
        });
    toast(message, {
      action: {
        label: t("undo"),
        onClick: () => {
          void result.undo().then((left) => {
            if (left > 0) toast.error(t("bringAllError", { count: left }));
          });
        },
      },
    });
  };
}

function Reschedule({ item, today }: { item: TodayItem; today: string }) {
  const t = useTranslations("studio.today");
  const tCard = useTranslations("studio.card");
  const run = useReschedule();
  const fieldId = useId();
  const [picking, setPicking] = useState(false);
  const [date, setDate] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const label = t("rescheduleLabel", { title: item.card.title || tCard("noTitle") });
  const move = (to: string) => void run([item], to);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            ref={trigger}
            variant="outline"
            size="sm"
            aria-label={label}
            className="shrink-0 max-sm:w-11 max-sm:bg-transparent max-sm:px-0 max-sm:text-muted-foreground"
          >
            <CalendarIcon aria-hidden="true" className="size-5 sm:hidden" />
            <span className="max-sm:hidden">{t("reschedule")}</span>
            <ChevronDownIcon aria-hidden="true" data-icon="inline-end" className="max-sm:hidden" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem onSelect={() => move(today)}>{t("toToday")}</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => move(addDays(today, 1))}>
            {t("tomorrow")}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              setDate(today);
              setPicking(true);
            }}
          >
            {t("pickDate")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={picking} onOpenChange={setPicking}>
        <DialogContent
          className="sm:max-w-xs"
          // O diálogo abre por um item do menu: ao fechar, o foco volta ao botão "Remarcar".
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            trigger.current?.focus();
          }}
        >
          <DialogTitle>{t("pickDate")}</DialogTitle>
          <DialogDescription>{label}</DialogDescription>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!isDateString(date)) return;
              setPicking(false);
              move(date);
            }}
          >
            <label htmlFor={fieldId} className="sr-only">
              {t("pickDate")}
            </label>
            <Input
              id={fieldId}
              type="date"
              required
              min={today}
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="h-11"
            />
            <DialogFooter className="mt-4">
              <Button type="submit">{t("reschedule")}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Row({ item, today }: { item: TodayItem; today: string }) {
  const t = useTranslations("studio.today");
  const tCard = useTranslations("studio.card");
  const { open } = useCardUrl();
  const { update } = useCards();
  const { card, tag, daysLate } = item;
  const title = card.title || tCard("noTitle");

  // Gravar leva a Edição; publicar leva a Publicado. Só aparece enquanto ainda faz sentido.
  const target: CardStatus | null =
    tag === "record"
      ? card.status === "idea" || card.status === "script" || card.status === "recording"
        ? "editing"
        : null
      : card.status !== "published"
        ? "published"
        : null;

  async function mark() {
    if (!target) return;
    const before = card.status;
    const ok = await update(card.id, { status: target });
    if (!ok) {
      toast.error(t("markError"));
      return;
    }
    toast(t(tag === "record" ? "markedRecorded" : "markedPublished", { title }), {
      action: {
        label: t("undo"),
        onClick: () => {
          void update(card.id, { status: before }).then((undone) => {
            if (!undone) toast.error(t("markError"));
          });
        },
      },
    });
  }

  return (
    <li className="flex min-h-15 items-center gap-2">
      {/* Sem círculo (etapa já passou), o espaço fica: os títulos não saem do lugar. */}
      <span className="-ml-[11px] flex size-11 shrink-0 items-center justify-center">
        {target ? (
          <button
            type="button"
            aria-label={t(tag === "record" ? "markRecordedLabel" : "markPublishedLabel", { title })}
            onClick={() => void mark()}
            className="group/check flex size-11 items-center justify-center rounded-full focus-visible:-outline-offset-8 focus-visible:outline-2 focus-visible:outline-solid"
          >
            <span className="flex size-[22px] items-center justify-center rounded-full border border-muted-foreground/80 transition-colors duration-150 group-hover/check:border-primary">
              <CheckIcon
                aria-hidden="true"
                className="size-3 text-primary opacity-0 transition-opacity duration-150 group-hover/check:opacity-100"
              />
            </span>
          </button>
        ) : null}
      </span>
      <button
        type="button"
        data-card-opener={card.id}
        onClick={() => open(card.id)}
        className="-ml-1 min-w-0 flex-1 self-stretch rounded-sm px-1 text-left focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-solid"
      >
        <span className="block truncate text-[15px] font-medium">{title}</span>
        <span className="flex items-center gap-1.5 text-[13px] leading-[18px] text-muted-foreground">
          <PlatformIcon platform={card.platform} className="size-3" />
          <span>{t(tag === "record" ? "tagRecord" : "tagPublish")}</span>
          {daysLate > 0 ? (
            <span className="truncate text-warning">· {t("daysLate", { days: daysLate })}</span>
          ) : null}
        </span>
      </button>
      {daysLate > 0 ? <Reschedule item={item} today={today} /> : null}
    </li>
  );
}

function RowList({ items, label, today }: { items: TodayItem[]; label: string; today: string }) {
  return (
    <ul aria-label={label} className="divide-y">
      {items.map((item) => (
        <Row key={itemKey(item)} item={item} today={today} />
      ))}
    </ul>
  );
}

function SectionTitle({ id, title, count }: { id: string; title: string; count?: number }) {
  return (
    <h2
      id={id}
      className="text-xl leading-[26px] font-semibold tracking-[-0.014em] desktop:sm:text-[17px] desktop:sm:leading-6"
    >
      {title}
      {count ? (
        <span className="ml-1.5 font-normal text-muted-foreground tabular-nums">{count}</span>
      ) : null}
    </h2>
  );
}

function Overdue({ items, today }: { items: TodayItem[]; today: string }) {
  const t = useTranslations("studio.today");
  const run = useReschedule();
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const hidden = items.length - OVERDUE_SHOWN;

  return (
    <section aria-labelledby="today-overdue" className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <SectionTitle id="today-overdue" title={t("overdue")} count={items.length} />
        {items.length >= 2 ? (
          <Button
            variant="link"
            className={LINK}
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void run(items, today, true).finally(() => setBusy(false));
            }}
          >
            {t("bringAll")}
          </Button>
        ) : null}
      </div>
      <RowList
        items={all ? items : items.slice(0, OVERDUE_SHOWN)}
        label={t("overdue")}
        today={today}
      />
      {hidden > 0 ? (
        <Button variant="link" className={LINK} aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? t("showLess") : t("showMore", { count: hidden })}
        </Button>
      ) : null}
    </section>
  );
}

/* No aplicativo: cabeçalho parado, conteúdo até 680 px rolando embaixo dele. */
const TODAY_ROOT =
  "space-y-10 desktop:sm:flex desktop:sm:min-h-0 desktop:sm:flex-1 desktop:sm:flex-col desktop:sm:space-y-0";
const TODAY_BODY = "desktop:sm:max-w-[720px]";

/** Título e data. No aplicativo é a faixa da janela, com o Novo à direita. */
function TodayHeader({ date }: { date?: string }) {
  const t = useTranslations("studio.today");
  const tContents = useTranslations("studio.contents");
  const { open } = useCardUrl();
  return (
    <header className={cn("desktop:sm:flex", FRAME_BAR)}>
      <div className="min-w-0 space-y-1 desktop:sm:flex desktop:sm:items-baseline desktop:sm:gap-2 desktop:sm:space-y-0">
        <h1
          className={cn(
            "text-[30px] leading-9 font-semibold tracking-[-0.022em] sm:text-[34px] sm:leading-10",
            FRAME_TITLE,
          )}
        >
          {t("title")}
        </h1>
        {date ? (
          <p className="text-[17px] leading-6 tracking-[-0.01em] text-muted-foreground desktop:sm:truncate desktop:sm:text-sm desktop:sm:leading-5">
            {date}
          </p>
        ) : null}
      </div>
      <Button
        size="sm"
        className="hidden desktop:sm:ml-auto desktop:sm:inline-flex desktop:sm:rounded-[8px]"
        onClick={() => open("new")}
      >
        <PlusIcon aria-hidden="true" data-icon="inline-start" />
        {tContents("new")}
      </Button>
    </header>
  );
}

/** A visão "Hoje": o que atrasou, o que gravar e publicar hoje e o que vem nos próximos 7 dias. */
export function TodayView() {
  const t = useTranslations("studio.today");
  const tCard = useTranslations("studio.card");
  const tBoard = useTranslations("studio.board");
  const locale = useLocale();
  const { cards, state, refresh } = useCards();
  const { open } = useCardUrl();
  const today = useMemo(() => todayLocal(), []);
  const sections = useMemo(() => buildToday(cards, today), [cards, today]);

  if (state === "loading") {
    return (
      <div aria-busy="true" className={TODAY_ROOT}>
        <TodayHeader />
        <ScreenBody className={TODAY_BODY}>
          <div className="space-y-10">
            <Skeleton className="h-40 w-full rounded-lg" />
            <Skeleton className="h-40 w-full rounded-lg" />
          </div>
        </ScreenBody>
      </div>
    );
  }
  if (state === "error") {
    return (
      <div className={TODAY_ROOT}>
        <TodayHeader />
        <ScreenBody className={TODAY_BODY}>
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center gap-3">
              {t("loadError")}
              <Button variant="outline" size="sm" onClick={() => void refresh()}>
                {tBoard("retry")}
              </Button>
            </AlertDescription>
          </Alert>
        </ScreenBody>
      </div>
    );
  }

  const forToday = [...sections.record, ...sections.publish];
  const allClear =
    forToday.length === 0 && sections.overdue.length === 0 && sections.upcoming.length === 0;
  const tomorrow = addDays(today, 1);

  return (
    <div className={TODAY_ROOT}>
      <TodayHeader date={formatLongDate(today, locale)} />
      <ScreenBody className={TODAY_BODY}>
        <div className="space-y-10">
          <FirstSteps />

          {allClear ? (
            <div className="flex flex-col items-center gap-4 px-6 py-12 text-center">
              <DinoMascot pose="empty" decorative className="size-24" sizes="96px" />
              <h2 className="text-xl font-semibold tracking-[-0.014em]">{t("allClearTitle")}</h2>
              <p className="max-w-[44ch] text-sm text-muted-foreground">{t("allClearText")}</p>
              <Button size="lg" onClick={() => open("new")}>
                <PlusIcon aria-hidden="true" data-icon="inline-start" />
                {tCard("new")}
              </Button>
            </div>
          ) : (
            <>
              {sections.overdue.length > 0 ? (
                <Overdue items={sections.overdue} today={today} />
              ) : null}

              <section aria-labelledby="today-now" className="space-y-2">
                <SectionTitle id="today-now" title={t("forToday")} count={forToday.length} />
                {forToday.length > 0 ? (
                  <RowList items={forToday} label={t("forToday")} today={today} />
                ) : (
                  <p className="text-muted-foreground">{t("emptyToday")}</p>
                )}
              </section>

              <section aria-labelledby="today-upcoming" className="space-y-3">
                <SectionTitle id="today-upcoming" title={t("upcoming")} />
                {sections.upcoming.length === 0 ? (
                  <p className="text-muted-foreground">{t("emptyUpcoming")}</p>
                ) : (
                  sections.upcoming.map((day) => {
                    const label =
                      day.date === tomorrow ? t("tomorrow") : formatLongDate(day.date, locale);
                    return (
                      <div key={day.date}>
                        <h3 className="text-[13px] leading-[18px] text-muted-foreground">
                          {label}
                        </h3>
                        <RowList items={day.items} label={label} today={today} />
                      </div>
                    );
                  })
                )}
              </section>
            </>
          )}
        </div>
      </ScreenBody>
    </div>
  );
}
