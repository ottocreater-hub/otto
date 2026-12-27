"use client";

import { useTranslations } from "next-intl";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { STATUSES, type CardStatus, type ContentCard } from "@/lib/cards/model";
import { STAGE_STYLE } from "@/lib/ui/studio-labels";
import { cn } from "@/lib/utils";

type Columns = Record<CardStatus, ContentCard[]>;

/** Onde a área precisa estar para o item ficar no meio dela, sem passar das pontas. */
function centered(box: HTMLElement, item: HTMLElement) {
  const left = item.offsetLeft - (box.clientWidth - item.offsetWidth) / 2;
  return Math.min(Math.max(left, 0), box.scrollWidth - box.clientWidth);
}

/** Abaixo de `md` uma coluna ocupa quase a tela toda, e a fila de etapas mostra as outras. */
const oneColumn = () => window.matchMedia("(max-width: 767px)").matches;

function behavior(): ScrollBehavior {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

/** Liga a fila de etapas à rolagem das colunas: abre na primeira com cartões e acompanha o dedo. */
export function useStageScroll(ready: boolean, columns: Columns) {
  const box = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState<CardStatus>(STATUSES[0]!);
  /** Destino de um toque na fila: até chegar lá, as colunas do caminho não mudam a escolha. */
  const goal = useRef<number | null>(null);
  const opened = useRef(false);

  const column = (status: CardStatus) =>
    box.current?.querySelector<HTMLElement>(`#col-${status}`) ?? null;

  useLayoutEffect(() => {
    if (!ready || opened.current) return;
    opened.current = true;
    const first = STATUSES.find((s) => columns[s].length > 0) ?? STATUSES[0]!;
    const target = column(first);
    if (!box.current || !target || !oneColumn()) return;
    box.current.scrollLeft = centered(box.current, target);
    setChosen(first);
  }, [ready, columns]);

  function choose(status: CardStatus) {
    const target = column(status);
    if (!box.current || !target) return;
    const left = centered(box.current, target);
    goal.current = Math.abs(box.current.scrollLeft - left) < 2 ? null : left;
    setChosen(status);
    box.current.scrollTo({ left, behavior: behavior() });
  }

  function onScroll() {
    const node = box.current;
    if (!node || !oneColumn()) return;
    if (goal.current !== null) {
      if (Math.abs(node.scrollLeft - goal.current) < 2) goal.current = null;
      return;
    }
    const middle = node.scrollLeft + node.clientWidth / 2;
    let nearest: CardStatus = STATUSES[0]!;
    let distance = Infinity;
    for (const status of STATUSES) {
      const element = column(status);
      if (!element) continue;
      const away = Math.abs(element.offsetLeft + element.offsetWidth / 2 - middle);
      if (away < distance) {
        nearest = status;
        distance = away;
      }
    }
    setChosen(nearest);
  }

  /** O dedo ou a roda assumem a rolagem. */
  const release = () => {
    goal.current = null;
  };

  return {
    chosen,
    choose,
    columnsProps: { ref: box, onScroll, onPointerDown: release, onWheel: release },
  };
}

/** Fila de etapas do quadro no celular. */
export function StageQueue({
  columns,
  chosen,
  onChoose,
}: {
  columns: Columns;
  chosen: CardStatus;
  onChoose: (status: CardStatus) => void;
}) {
  const t = useTranslations("studio");
  const box = useRef<HTMLElement>(null);

  // Só a fila rola: `scrollIntoView` mexeria também na página.
  useEffect(() => {
    const node = box.current;
    const item = node?.querySelector<HTMLElement>('[aria-current="true"]');
    if (node && item) node.scrollTo({ left: centered(node, item), behavior: behavior() });
  }, [chosen]);

  return (
    <nav
      ref={box}
      aria-label={t("board.jump")}
      className="relative -mx-5 mb-3 flex gap-2 overflow-x-auto px-5 py-0.5 [scrollbar-width:none] md:hidden desktop:sm:hidden [&::-webkit-scrollbar]:hidden"
    >
      {STATUSES.map((status) => (
        <button
          key={status}
          type="button"
          aria-current={status === chosen ? "true" : undefined}
          onClick={() => onChoose(status)}
          className={cn(
            "flex h-11 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm transition-colors duration-150 focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid",
            status === chosen
              ? "bg-accent font-semibold text-accent-foreground"
              : "bg-secondary font-medium text-foreground",
          )}
        >
          <span aria-hidden="true" className={cn("size-2 rounded-full", STAGE_STYLE[status].dot)} />
          {t(`stage.${status}`)}
          <span
            className={cn("tabular-nums", status === chosen ? undefined : "text-muted-foreground")}
          >
            {columns[status].length}
          </span>
        </button>
      ))}
    </nav>
  );
}
