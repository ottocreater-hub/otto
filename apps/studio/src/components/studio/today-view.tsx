"use client";

import { Check, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";
import { toast } from "sonner";
import { DinoMascot } from "@/components/brand/dino-mascot";
import { StageBadge } from "@/components/studio/chips";
import { useCardUrl } from "@/components/studio/card-url";
import { useCards } from "@/components/studio/cards-provider";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { addDays, todayLocal } from "@/lib/cards/calendar";
import type { CardStatus } from "@/lib/cards/model";
import { buildToday, type TodayItem } from "@/lib/cards/today";
import { formatLongDate, localDate, upperFirst } from "@/lib/ui/format";
import { PLATFORM_STYLE, STAGE_STYLE } from "@/lib/ui/studio-labels";
import { cn } from "@/lib/utils";

type Tone = "record" | "publish" | "overdue";

/** Bolinha de cor do título da seção: roxo (gravar), cor de "Publicado" (publicar) ou âmbar (atrasados). */
const DOT: Record<Tone, string> = {
  record: "bg-primary",
  publish: STAGE_STYLE.published.dot,
  overdue: "bg-amber-500",
};

function SectionTitle({
  id,
  tone,
  title,
  count,
}: {
  id: string;
  tone: Tone;
  title: string;
  count: number;
}) {
  return (
    <h2 id={id} className="flex items-center gap-2 text-xl font-semibold">
      <span aria-hidden="true" className={cn("size-2.5 rounded-full", DOT[tone])} />
      {title}
      <span className="text-sm font-normal text-muted-foreground tabular-nums">{count}</span>
    </h2>
  );
}

function Row({ item }: { item: TodayItem }) {
  const t = useTranslations("studio.today");
  const tCard = useTranslations("studio.card");
  const { open } = useCardUrl();
  const { update } = useCards();
  const { card, tag, daysLate } = item;
  const Icon = PLATFORM_STYLE[card.platform].icon;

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
    const title = card.title || tCard("noTitle");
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
    <li className="flex h-14 items-center">
      <button
        type="button"
        onClick={() => open(card.id)}
        className="flex h-full min-w-0 flex-1 items-center gap-3 px-4 text-left outline-none first:rounded-t-xl last:rounded-b-xl hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">
            {card.title || tCard("noTitle")}
          </span>
          {daysLate > 0 ? (
            <span className="block truncate text-xs text-amber-700 dark:text-amber-400">
              {t(tag === "record" ? "lateRecord" : "latePublish", { days: daysLate })}
            </span>
          ) : null}
        </span>
        <StageBadge status={card.status} className="max-sm:hidden" />
        <Badge variant={tag === "record" ? "default" : "outline"}>
          {t(tag === "record" ? "tagRecord" : "tagPublish")}
        </Badge>
      </button>
      {target ? (
        <Button
          variant="outline"
          size="sm"
          className="mr-3 ml-1 shrink-0"
          onClick={() => void mark()}
        >
          <Check aria-hidden="true" data-icon="inline-start" />
          <span className="max-sm:sr-only">
            {t(tag === "record" ? "markRecorded" : "markPublished")}
          </span>
        </Button>
      ) : null}
    </li>
  );
}

function RowList({ items, label }: { items: TodayItem[]; label: string }) {
  return (
    <ul aria-label={label} className="divide-y rounded-xl ring-1 ring-border/70">
      {items.map((item) => (
        <Row key={`${item.card.id}:${item.tag}`} item={item} />
      ))}
    </ul>
  );
}

/** A visão "Hoje": o que gravar e publicar hoje, o que atrasou e o que vem nos próximos 7 dias. */
export function TodayView() {
  const t = useTranslations("studio.today");
  const tCard = useTranslations("studio.card");
  const tBoard = useTranslations("studio.board");
  const locale = useLocale();
  const { cards, state, refresh } = useCards();
  const { open } = useCardUrl();
  const today = useMemo(() => todayLocal(), []);
  const sections = useMemo(() => buildToday(cards, today), [cards, today]);

  const title = (
    <h1 className="font-display text-4xl font-semibold tracking-tight lg:text-5xl">{t("title")}</h1>
  );

  if (state === "loading") {
    return (
      <div aria-busy="true" className="space-y-8">
        {title}
        <Skeleton className="h-40 w-full rounded-xl" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    );
  }
  if (state === "error") {
    return (
      <div className="space-y-8">
        {title}
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            {t("loadError")}
            <Button variant="outline" size="sm" onClick={() => void refresh()}>
              {tBoard("retry")}
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const dateLabel = upperFirst(
    new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" }).format(
      localDate(today),
    ),
    locale,
  );
  const allClear =
    sections.record.length === 0 &&
    sections.publish.length === 0 &&
    sections.overdue.length === 0 &&
    sections.upcoming.length === 0;
  const tomorrow = addDays(today, 1);

  return (
    <div className="space-y-12">
      <header className="space-y-2">
        {title}
        <p className="text-lg text-muted-foreground">{dateLabel}</p>
        <p className="text-sm text-muted-foreground">
          {t("summary", { record: sections.record.length, publish: sections.publish.length })}
        </p>
      </header>

      {allClear ? (
        <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed px-6 py-12 text-center">
          <DinoMascot pose="empty" decorative className="size-24" sizes="96px" />
          <h2 className="font-display text-xl font-semibold tracking-tight">
            {t("allClearTitle")}
          </h2>
          <p className="max-w-[44ch] text-sm text-muted-foreground">{t("allClearText")}</p>
          <Button size="lg" onClick={() => open("new")}>
            <Plus aria-hidden="true" data-icon="inline-start" />
            {tCard("new")}
          </Button>
        </div>
      ) : (
        <>
          <section aria-labelledby="today-record" className="space-y-3">
            <SectionTitle
              id="today-record"
              tone="record"
              title={t("recordToday")}
              count={sections.record.length}
            />
            {sections.record.length > 0 ? (
              <RowList items={sections.record} label={t("recordToday")} />
            ) : (
              <p className="text-sm text-muted-foreground">{t("emptyRecord")}</p>
            )}
          </section>

          <section aria-labelledby="today-publish" className="space-y-3">
            <SectionTitle
              id="today-publish"
              tone="publish"
              title={t("publishToday")}
              count={sections.publish.length}
            />
            {sections.publish.length > 0 ? (
              <RowList items={sections.publish} label={t("publishToday")} />
            ) : (
              <p className="text-sm text-muted-foreground">{t("emptyPublish")}</p>
            )}
          </section>

          {sections.overdue.length > 0 ? (
            <section aria-labelledby="today-overdue" className="space-y-3">
              <SectionTitle
                id="today-overdue"
                tone="overdue"
                title={t("overdue")}
                count={sections.overdue.length}
              />
              <RowList items={sections.overdue} label={t("overdue")} />
            </section>
          ) : null}

          <section aria-labelledby="today-upcoming" className="space-y-4">
            <h2 id="today-upcoming" className="text-xl font-semibold">
              {t("upcoming")}
            </h2>
            {sections.upcoming.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("emptyUpcoming")}</p>
            ) : (
              sections.upcoming.map((day) => {
                const label =
                  day.date === tomorrow ? t("tomorrow") : formatLongDate(day.date, locale);
                return (
                  <div key={day.date} className="space-y-2">
                    <h3 className="text-sm font-medium text-muted-foreground">{label}</h3>
                    <RowList items={day.items} label={label} />
                  </div>
                );
              })
            )}
          </section>
        </>
      )}
    </div>
  );
}
