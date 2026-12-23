"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from "react";
import { PlatformChip } from "@/components/studio/chips";
import { Button } from "@/components/ui/button";
import { todayLocal, weekDays } from "@/lib/cards/calendar";
import { STATUSES, type CardStatus } from "@/lib/cards/model";
import {
  INITIAL_PREVIEW,
  needsRecording,
  previewReducer,
  type PreviewAsk,
  type PreviewCard,
  type PreviewCardId,
  type PreviewView,
} from "@/lib/landing/preview";
import { STAGE_STYLE } from "@/lib/ui/studio-labels";
import { cn } from "@/lib/utils";
import { useCardDrag } from "./use-card-drag";

const VIEWS: PreviewView[] = ["board", "calendar"];
const ASKS: { ask: PreviewAsk; label: "ask1" | "ask2" | "ask3" }[] = [
  { ask: "plan", label: "ask1" },
  { ask: "move", label: "ask2" },
  { ask: "missing", label: "ask3" },
];
/** Segunda-feira fixa (01/01/2024): dá o nome dos dias sem ler o relógio no servidor. */
const REFERENCE_WEEK = weekDays("2024-01-01");
const noSubscribe = () => () => {};

/**
 * Datas da semana atual. O servidor (e a página sem JavaScript) mostra só o nome do dia; o número
 * entra no navegador, no fuso de quem está vendo.
 */
function useDayLabels() {
  const locale = useLocale();
  const today = useSyncExternalStore(
    noSubscribe,
    () => todayLocal(),
    () => null,
  );
  return useMemo(() => {
    const format = (date: string, options: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(
        new Date(`${date}T00:00:00Z`),
      );
    const week = today ? weekDays(today) : null;
    return REFERENCE_WEEK.map((reference, i) => {
      const weekday = format(reference, { weekday: "short" });
      const date = week?.[i];
      return {
        head: date ? `${weekday} ${format(date, { day: "numeric" })}` : weekday,
        card: date ? format(date, { day: "numeric", month: "short" }) : weekday,
      };
    });
  }, [locale, today]);
}

function CardBody({ card, date }: { card: PreviewCard; date?: string }) {
  const t = useTranslations("studio.landing");
  return (
    <>
      <span className="line-clamp-3 text-sm leading-5 font-medium">{t(card.id)}</span>
      <span className="mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <PlatformChip platform={card.platform} />
        {date ? <span className="tabular-nums">{date}</span> : null}
      </span>
    </>
  );
}

const CARD = "flex flex-col rounded-[12px] bg-card p-3 text-left";
const ENTER =
  "animate-in fade-in slide-in-from-top-2 fill-mode-backwards duration-200 motion-reduce:animate-none";
const COLUMN = "flex shrink-0 snap-start flex-col gap-2 rounded-[16px] bg-muted p-2";

/**
 * Prévia interativa: quadro e calendário com sete cartões de exemplo e três pedidos prontos.
 * Não faz pedido nenhum à internet e não guarda nada.
 */
export function PreviewDemo() {
  const t = useTranslations("studio");
  const [state, dispatch] = useReducer(previewReducer, INITIAL_PREVIEW);
  const days = useDayLabels();
  const scroller = useRef<HTMLDivElement>(null);
  /** Coluna a trazer para a vista (no celular só cabe uma). */
  const [reveal, setReveal] = useState<{ index: number; n: number } | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const show = (index: number) => setReveal((r) => ({ index, n: (r?.n ?? 0) + 1 }));

  useEffect(() => {
    const box = scroller.current;
    const column = box?.children[reveal?.index ?? -1] as HTMLElement | undefined;
    // Só rola dentro da janela: a página não se mexe.
    if (box && column) box.scrollTo({ left: column.offsetLeft - box.offsetLeft - 8 });
  }, [reveal]);

  const titleOf = (id: PreviewCardId) => t(`landing.${id}`);
  const say = (key: "picked" | "dropped" | "dragCancelled", id: PreviewCardId) =>
    setAnnouncement(t(`board.${key}`, { title: titleOf(id) }));
  const sayMoved = (id: PreviewCardId, status: CardStatus) =>
    setAnnouncement(t("board.moved", { title: titleOf(id), status: t(`stage.${status}`) }));

  const drag = useCardDrag({
    scroller,
    onDrop: (id, status) => {
      dispatch({ type: "stage", id, status });
      sayMoved(id, status);
    },
    onPick: (id) => say("picked", id),
    onTarget: (id, status) => {
      sayMoved(id, status);
      show(STATUSES.indexOf(status));
    },
    onCancel: (id) => say("dragCancelled", id),
    onSame: (id) => say("dropped", id),
  });

  function ask(next: PreviewAsk) {
    dispatch({ type: "ask", ask: next });
    show(next === "move" ? 4 : 0);
  }

  const pending = state.cards.filter(needsRecording).length;
  const reply =
    state.asked === "plan"
      ? t("landing.reply1")
      : state.asked === "move"
        ? t("landing.reply2")
        : state.asked === "missing"
          ? t("landing.reply3", { count: pending })
          : null;
  const dragged = drag.pointer ? state.cards.find((c) => c.id === drag.pointer?.id) : undefined;

  return (
    <section
      aria-label={t("landing.previewLabel")}
      className="w-full rounded-[20px] bg-background p-3 text-left shadow-float md:p-4"
    >
      <div className="grid grid-cols-[1fr_auto] items-center gap-2 md:grid-cols-[1fr_auto_1fr]">
        <p className="px-1 text-[13px] text-muted-foreground">{t("landing.previewNote")}</p>
        <div
          data-needs-js=""
          className="order-last col-span-2 flex justify-self-center rounded-[10px] bg-muted p-1 md:order-none md:col-span-1"
        >
          {VIEWS.map((view) => (
            <Button
              key={view}
              variant="ghost"
              size="sm"
              aria-pressed={state.view === view}
              className="aria-pressed:bg-background aria-pressed:shadow-xs dark:aria-pressed:bg-secondary"
              onClick={() => {
                dispatch({ type: "view", view });
                show(0);
              }}
            >
              {t(`nav.${view}`)}
            </Button>
          ))}
        </div>
        <Button
          data-needs-js=""
          variant="link"
          size="sm"
          className="justify-self-end"
          onClick={() => {
            dispatch({ type: "reset" });
            setAnnouncement("");
            show(0);
          }}
        >
          {t("landing.previewReset")}
        </Button>
      </div>

      <div
        ref={scroller}
        className={cn(
          "mt-3 flex min-h-[300px] scroll-smooth gap-2 overflow-x-auto p-1 motion-reduce:scroll-auto",
          !drag.pointer && "snap-x snap-mandatory",
          state.view === "board"
            ? "md:grid md:grid-cols-5 md:overflow-visible"
            : "lg:grid lg:grid-cols-7 lg:overflow-visible",
        )}
      >
        {state.view === "board"
          ? STATUSES.map((status) => {
              const cards = state.cards
                .filter((c) => c.status === status)
                .sort((a, b) => a.day - b.day);
              const target = drag.pointer?.over === status || drag.keyboard?.target === status;
              return (
                <div
                  key={status}
                  data-status={status}
                  role="group"
                  aria-label={t("board.columnLabel", {
                    status: t(`stage.${status}`),
                    count: cards.length,
                  })}
                  className={cn(COLUMN, "w-[86%] md:w-auto", target && "bg-accent")}
                >
                  <p className="flex items-center gap-2 px-1.5 py-1 text-sm font-semibold">
                    <span
                      aria-hidden="true"
                      className={cn("size-2 rounded-full", STAGE_STYLE[status].dot)}
                    />
                    {t(`stage.${status}`)}
                    <span className="font-normal text-muted-foreground tabular-nums">
                      {cards.length}
                    </span>
                  </p>
                  {cards.map((card) => (
                    <button
                      key={card.id}
                      type="button"
                      data-card={card.id}
                      aria-describedby="preview-drag-hint"
                      className={cn(
                        CARD,
                        "cursor-grab touch-manipulation select-none [-webkit-touch-callout:none] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid active:cursor-grabbing",
                        state.asked === "missing" && needsRecording(card) && "ring-2 ring-ring",
                        (drag.pointer?.id === card.id || drag.keyboard?.id === card.id) &&
                          "opacity-50",
                      )}
                      {...drag.bind(card.id, card.status)}
                    >
                      <CardBody card={card} date={days[card.day]?.card} />
                    </button>
                  ))}
                </div>
              );
            })
          : days.map((day, index) => (
              <div key={index} className={cn(COLUMN, "w-[70%] sm:w-44 lg:w-auto")}>
                <p className="px-1.5 py-1 text-sm font-semibold tabular-nums">{day.head}</p>
                {state.cards
                  .filter((c) => c.day === index)
                  .map((card, position) => {
                    const entering =
                      state.fresh &&
                      (state.asked === "plan" || (state.asked === "move" && card.id === "demo3"));
                    return (
                      <div
                        key={`${card.id}-${entering ? state.run : 0}`}
                        className={cn(CARD, entering && ENTER)}
                        style={
                          entering && state.asked === "plan"
                            ? { animationDelay: `${(index + position) * 60}ms` }
                            : undefined
                        }
                      >
                        <CardBody card={card} />
                      </div>
                    );
                  })}
              </div>
            ))}
      </div>

      <div data-needs-js="" className="mt-3 flex flex-wrap items-center gap-2 px-1">
        <p className="mr-1 text-[13px] text-muted-foreground max-sm:w-full">
          {t("landing.askLabel")}
        </p>
        {ASKS.map((item) => (
          <Button
            key={item.ask}
            variant="secondary"
            size="sm"
            className={cn(
              "h-auto min-h-8 rounded-full px-3.5 py-1.5 text-left whitespace-normal max-sm:h-auto max-sm:min-h-11",
              (state.asked ?? "plan") === item.ask && "bg-accent text-accent-foreground",
            )}
            onClick={() => ask(item.ask)}
          >
            {t(`landing.${item.label}`)}
          </Button>
        ))}
      </div>
      <p role="status" aria-live="polite" className="min-h-6 px-1 pt-2 text-sm font-medium">
        {reply ? <span key={state.run}>{reply}</span> : null}
      </p>

      <p id="preview-drag-hint" className="sr-only">
        {t("board.dragHint")}
      </p>
      <p aria-live="assertive" className="sr-only">
        {announcement}
      </p>

      {drag.pointer && dragged ? (
        <div
          aria-hidden="true"
          className={cn(CARD, "pointer-events-none fixed z-[60] shadow-float")}
          style={{
            left: drag.pointer.x - drag.pointer.offsetX,
            top: drag.pointer.y - drag.pointer.offsetY,
            width: drag.pointer.width,
          }}
        >
          <CardBody card={dragged} date={days[dragged.day]?.card} />
        </div>
      ) : null}
    </section>
  );
}
