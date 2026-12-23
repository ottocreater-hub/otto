"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
  type Announcements,
  type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { CopyIcon, PlusIcon } from "@/components/icons";
import { useTranslations } from "next-intl";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { BoardCardBody } from "@/components/studio/board-card";
import { useCardUrl } from "@/components/studio/card-url";
import { useCards } from "@/components/studio/cards-provider";
import { ScreenBody } from "@/components/studio/frame";
import { ScreenHeader } from "@/components/studio/screen-header";
import { usePlatformFilter } from "@/components/studio/toolbar";
import { EmptyState } from "@/components/empty-state";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useDesktop } from "@/hooks/use-desktop";
import { todayLocal } from "@/lib/cards/calendar";
import {
  filterByPlatform,
  groupByStatus,
  isStatus,
  STATUSES,
  type CardStatus,
  type ContentCard,
} from "@/lib/cards/model";
import { STAGE_STYLE } from "@/lib/ui/studio-labels";
import { cn } from "@/lib/utils";

/**
 * Teclado: as setas esquerda/direita NÃO movem o cartão pela tela. Quando a coluna de destino fica além da
 * metade da área rolável (o quadro ficou mais estreito com a barra lateral), o dnd-kit só rola a área e
 * ignora a tecla, e o aviso dizia "movido para X" sem mover. Por isso o destino é um estado próprio
 * (`kbTarget`, ver `BoardView`), independente de geometria e de rolagem, e o Espaço solta o cartão lá.
 * O getter só desliga o passo de 25 px do dnd-kit.
 */
const noKeyboardMove: KeyboardCoordinateGetter = () => undefined;

function DraggableCard({
  card,
  today,
  fresh,
  onOpen,
  onStep,
}: {
  card: ContentCard;
  today: string;
  fresh: boolean;
  onOpen: () => void;
  onStep: (direction: -1 | 1) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: card.id,
  });
  // No aplicativo a coluna rola por dentro: o original fica no lugar e só a cópia acompanha o mouse.
  const desktop = useDesktop();
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      data-card-opener={card.id}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (isDragging && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
          e.preventDefault();
          onStep(e.key === "ArrowRight" ? 1 : -1);
          return;
        }
        listeners?.onKeyDown?.(e);
        if (e.key === "Enter" && !e.defaultPrevented) onOpen();
      }}
      style={desktop ? undefined : { transform: CSS.Translate.toString(transform) }}
      className={cn(
        "cursor-grab touch-manipulation rounded-lg bg-card p-3 text-left transition-colors duration-150 outline-none select-none hover:bg-card/60 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid active:cursor-grabbing",
        isDragging && "opacity-40",
        fresh &&
          "animate-in ring-2 ring-primary/60 duration-300 fade-in zoom-in-95 motion-reduce:animate-none",
      )}
    >
      <BoardCardBody card={card} today={today} />
    </div>
  );
}

function Column({
  status,
  cards,
  today,
  freshIds,
  dragging,
  highlighted,
  onOpen,
  onAdd,
  onStep,
}: {
  status: CardStatus;
  cards: ContentCard[];
  today: string;
  freshIds: ReadonlySet<string>;
  dragging: boolean;
  highlighted: boolean;
  onOpen: (id: string) => void;
  onAdd: (status: CardStatus) => void;
  onStep: (direction: -1 | 1) => void;
}) {
  const t = useTranslations("studio");
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const label = t(`stage.${status}`);
  return (
    <section
      id={`col-${status}`}
      aria-label={t("board.columnLabel", { status: label, count: cards.length })}
      className={cn(
        "group flex w-[85vw] shrink-0 snap-center flex-col rounded-xl bg-muted p-2 transition-colors duration-150 md:min-h-[35rem] md:w-72 md:snap-align-none xl:w-auto xl:min-w-0 xl:flex-1 xl:basis-0",
        "desktop:sm:min-h-0 desktop:sm:w-72 desktop:sm:snap-align-none desktop:xl:w-auto",
        (isOver || highlighted) && "bg-accent",
        highlighted && "ring-2 ring-primary/40",
      )}
    >
      <header className="mb-2 flex h-7 items-center gap-2 pl-1.5">
        <span aria-hidden="true" className={cn("size-2 rounded-full", STAGE_STYLE[status].dot)} />
        <h2 className="truncate text-sm font-semibold">{label}</h2>
        <span className="text-sm text-muted-foreground tabular-nums">{cards.length}</span>
        <Button
          variant="ghost"
          size="icon-sm"
          className="ml-auto text-muted-foreground transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100 pointer-coarse:opacity-100"
          aria-label={t("board.addIn", { status: label })}
          onClick={() => onAdd(status)}
        >
          <PlusIcon aria-hidden="true" />
        </Button>
      </header>
      <div
        ref={setNodeRef}
        className="flex min-h-40 flex-1 flex-col gap-2 desktop:sm:-m-1 desktop:sm:min-h-0 desktop:sm:overflow-y-auto desktop:sm:p-1"
      >
        {cards.length === 0 ? (
          dragging ? (
            <p className="p-4 text-center text-[13px] leading-[18px] text-muted-foreground">
              {t("board.dropHere")}
            </p>
          ) : null
        ) : (
          cards.map((card) => (
            <DraggableCard
              key={card.id}
              card={card}
              today={today}
              fresh={freshIds.has(card.id)}
              onOpen={() => onOpen(card.id)}
              onStep={onStep}
            />
          ))
        )}
      </div>
    </section>
  );
}

export function BoardView() {
  const t = useTranslations("studio.nav");
  return (
    <>
      <ScreenHeader title={t("board")} />
      <ScreenBody className="desktop:sm:flex desktop:sm:h-full desktop:sm:flex-col desktop:sm:px-0 desktop:sm:pt-4 desktop:sm:pb-0">
        <Board />
      </ScreenBody>
    </>
  );
}

function Board() {
  const t = useTranslations("studio");
  const { cards, state, freshIds, refresh, move } = useCards();
  const { open } = useCardUrl();
  const { selected, set } = usePlatformFilter();
  const [activeId, setActiveId] = useState<string | null>(null);
  /** Destino escolhido com as setas durante um arrasto por teclado; `null` no arrasto com ponteiro. */
  const [kbTarget, setKbTarget] = useState<CardStatus | null>(null);
  const kbRef = useRef<CardStatus | null>(null);
  const today = useMemo(() => todayLocal(), []);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, {
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space"] },
      coordinateGetter: noKeyboardMove,
    }),
  );

  const visible = useMemo(() => filterByPlatform(cards, selected), [cards, selected]);
  const columns = useMemo(() => groupByStatus(visible), [visible]);
  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const active = activeId ? byId.get(activeId) : undefined;

  const statusName = (id: unknown) => (isStatus(id) ? t(`stage.${id}`) : "");
  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      t("board.picked", { title: byId.get(String(active.id))?.title ?? "" }),
    onDragOver: ({ active, over }) =>
      over && kbRef.current === null
        ? t("board.moved", {
            title: byId.get(String(active.id))?.title ?? "",
            status: statusName(over.id),
          })
        : undefined,
    onDragEnd: ({ active, over }) => {
      const destination = kbRef.current ?? over?.id;
      return destination
        ? t("board.moved", {
            title: byId.get(String(active.id))?.title ?? "",
            status: statusName(destination),
          })
        : t("board.dropped", { title: byId.get(String(active.id))?.title ?? "" });
    },
    onDragCancel: ({ active }) =>
      t("board.dragCancelled", { title: byId.get(String(active.id))?.title ?? "" }),
  };

  function onDragStart(e: DragStartEvent) {
    setActiveId(String(e.active.id));
    // Arrasto por teclado começa na coluna do próprio cartão; com o ponteiro vale o `over` do dnd-kit.
    const fromKeyboard = e.activatorEvent instanceof KeyboardEvent;
    const start = byId.get(String(e.active.id))?.status ?? null;
    kbRef.current = fromKeyboard ? start : null;
    setKbTarget(fromKeyboard ? start : null);
  }
  function onDragEnd(e: DragEndEvent) {
    setActiveId(null);
    setKbTarget(null);
    const card = byId.get(String(e.active.id));
    // `kbRef` fica até o próximo arrasto para o aviso de leitor de tela de `onDragEnd` ler o mesmo destino.
    const target = kbRef.current ?? e.over?.id;
    if (!card || !isStatus(target) || target === card.status) return;
    void move(card.id, target);
  }
  function onDragCancel() {
    setActiveId(null);
    setKbTarget(null);
    kbRef.current = null;
  }
  /** Seta esquerda/direita num arrasto por teclado: vai para a coluna vizinha e a traz para a vista. */
  function stepColumn(direction: -1 | 1) {
    const current = kbRef.current;
    if (!current) return;
    const next = STATUSES[STATUSES.indexOf(current) + direction];
    if (!next) return;
    kbRef.current = next;
    setKbTarget(next);
    document.getElementById(`col-${next}`)?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }

  if (state === "loading") {
    return (
      <div className="flex gap-4 overflow-hidden desktop:sm:px-4" aria-busy="true">
        {STATUSES.map((s) => (
          <Skeleton key={s} className="h-96 w-72 shrink-0 rounded-xl" />
        ))}
      </div>
    );
  }
  if (state === "error") {
    return (
      <Alert variant="destructive" className="max-w-xl desktop:sm:mx-4">
        <AlertDescription className="flex flex-wrap items-center gap-3">
          {t("board.loadError")}
          <Button variant="outline" size="sm" onClick={() => void refresh()}>
            {t("board.retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }
  if (cards.length === 0) {
    const prompt = t("board.examplePrompt");
    return (
      <div className="desktop:sm:px-4">
        <EmptyState
          title={t("board.emptyTitle")}
          description={t("board.emptyText")}
          action={
            <div className="flex flex-col items-center gap-3">
              <code className="rounded-md border bg-muted px-3 py-2 text-sm">{prompt}</code>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    void navigator.clipboard
                      ?.writeText(prompt)
                      .then(() => toast(t("board.copied")));
                  }}
                >
                  <CopyIcon aria-hidden="true" data-icon="inline-start" />
                  {t("board.copyPrompt")}
                </Button>
                <Button onClick={() => open("new")}>
                  <PlusIcon aria-hidden="true" data-icon="inline-start" />
                  {t("card.new")}
                </Button>
              </div>
            </div>
          }
        />
      </div>
    );
  }

  const filtered = selected.length > 0;
  return (
    <div className="desktop:sm:flex desktop:sm:min-h-0 desktop:sm:flex-1 desktop:sm:flex-col">
      {filtered && visible.length === 0 ? (
        <div className="mb-4 flex items-center gap-3 text-sm text-muted-foreground desktop:sm:px-4">
          {t("board.noMatch")}
          <Button variant="outline" size="sm" onClick={() => set([])}>
            {t("board.clearFilter")}
          </Button>
        </div>
      ) : null}
      <DndContext
        sensors={sensors}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={onDragCancel}
        accessibility={{
          announcements,
          screenReaderInstructions: { draggable: t("board.dragHint") },
        }}
      >
        <div className="relative -mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-4 md:mx-0 md:snap-none md:px-0 desktop:sm:mx-0 desktop:sm:min-h-0 desktop:sm:flex-1 desktop:sm:snap-none desktop:sm:px-4 desktop:sm:pb-4">
          {STATUSES.map((status) => (
            <Column
              key={status}
              status={status}
              cards={columns[status]}
              today={today}
              freshIds={freshIds}
              dragging={activeId !== null}
              highlighted={kbTarget === status}
              onOpen={(id) => open(id)}
              onAdd={(s) => open("new", { status: s })}
              onStep={stepColumn}
            />
          ))}
        </div>
        <p role="status" aria-live="polite" className="sr-only">
          {kbTarget && active
            ? t("board.moved", { title: active.title, status: statusName(kbTarget) })
            : null}
        </p>
        <DragOverlay>
          {active ? (
            <div className="rounded-lg bg-card p-3 text-left shadow-float">
              <BoardCardBody card={active} today={today} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
