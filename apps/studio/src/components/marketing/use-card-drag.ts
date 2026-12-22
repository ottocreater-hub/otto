"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { isStatus, STATUSES, type CardStatus } from "@/lib/cards/model";
import type { PreviewCardId } from "@/lib/landing/preview";

/**
 * Arrasto da prévia, sem biblioteca para a landing continuar leve. Mesmos gestos do quadro real:
 * mouse arrasta depois de 6 px, dedo depois de segurar 200 ms, e no teclado Espaço pega, as setas
 * escolhem a etapa, Espaço solta e Esc cancela.
 */
type Pointer = {
  id: PreviewCardId;
  x: number;
  y: number;
  offsetX: number;
  offsetY: number;
  width: number;
  over: CardStatus | null;
};

type Keyboard = { id: PreviewCardId; from: CardStatus; target: CardStatus };

export function useCardDrag(handlers: {
  scroller: RefObject<HTMLDivElement | null>;
  onDrop: (id: PreviewCardId, status: CardStatus) => void;
  onPick: (id: PreviewCardId) => void;
  onTarget: (id: PreviewCardId, status: CardStatus) => void;
  onCancel: (id: PreviewCardId) => void;
  onSame: (id: PreviewCardId) => void;
}) {
  const [pointer, setPointer] = useState<Pointer | null>(null);
  const [keyboard, setKeyboard] = useState<Keyboard | null>(null);
  /** Cartão que mudou de coluna pelo teclado: o foco volta para ele. */
  const [refocus, setRefocus] = useState<PreviewCardId | null>(null);
  const dragging = useRef(false);
  const stop = useRef<(() => void) | null>(null);

  useEffect(() => {
    // Precisa estar registrado antes do toque (Safari): só bloqueia a rolagem durante um arrasto.
    const block = (e: TouchEvent) => {
      if (dragging.current) e.preventDefault();
    };
    window.addEventListener("touchmove", block, { passive: false });
    return () => {
      window.removeEventListener("touchmove", block);
      stop.current?.();
    };
  }, []);

  useEffect(() => {
    if (!refocus) return;
    handlers.scroller.current
      ?.querySelector<HTMLElement>(`[data-card="${refocus}"]`)
      ?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- consome o pedido de foco
    setRefocus(null);
  }, [refocus, handlers.scroller]);

  function columnAt(x: number, y: number): CardStatus | null {
    const columns = handlers.scroller.current?.querySelectorAll<HTMLElement>("[data-status]");
    for (const column of columns ?? []) {
      const r = column.getBoundingClientRect();
      const status = column.dataset.status;
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom && isStatus(status)) {
        return status;
      }
    }
    return null;
  }

  function start(e: React.PointerEvent<HTMLElement>, id: PreviewCardId, from: CardStatus) {
    if (e.button !== 0) return;
    stop.current?.();
    const rect = e.currentTarget.getBoundingClientRect();
    const origin = { x: e.clientX, y: e.clientY };
    const touch = e.pointerType === "touch";
    const pointerId = e.pointerId;
    let at = origin;
    let frame = 0;

    const update = () =>
      setPointer({
        id,
        ...at,
        offsetX: origin.x - rect.left,
        offsetY: origin.y - rect.top,
        width: rect.width,
        over: columnAt(at.x, at.y),
      });
    // Perto da borda, rola as colunas (no celular só cabe uma).
    const scroll = () => {
      const box = handlers.scroller.current;
      if (box) {
        const r = box.getBoundingClientRect();
        const step = at.x < r.left + 40 ? -8 : at.x > r.right - 40 ? 8 : 0;
        if (step && box.scrollWidth > box.clientWidth) {
          box.scrollBy({ left: step, behavior: "instant" });
          update();
        }
      }
      frame = requestAnimationFrame(scroll);
    };
    const activate = () => {
      dragging.current = true;
      update();
      frame = requestAnimationFrame(scroll);
    };
    const timer = touch ? window.setTimeout(activate, 200) : 0;

    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      at = { x: ev.clientX, y: ev.clientY };
      if (dragging.current) return update();
      if (Math.hypot(at.x - origin.x, at.y - origin.y) <= 6) return;
      // Dedo que anda antes da hora está rolando a página.
      if (touch) end();
      else activate();
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const over = dragging.current ? columnAt(ev.clientX, ev.clientY) : null;
      end();
      if (over && over !== from) handlers.onDrop(id, over);
    };
    const cancel = (ev: PointerEvent) => {
      if (ev.pointerId === pointerId) end();
    };
    function end() {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      dragging.current = false;
      stop.current = null;
      setPointer(null);
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    stop.current = end;
  }

  function onKeyDown(e: React.KeyboardEvent, id: PreviewCardId, status: CardStatus) {
    const picked = keyboard?.id === id ? keyboard : null;
    if (e.key === " ") {
      e.preventDefault();
      if (!picked) {
        setKeyboard({ id, from: status, target: status });
        handlers.onPick(id);
        return;
      }
      setKeyboard(null);
      if (picked.target === picked.from) return handlers.onSame(id);
      handlers.onDrop(id, picked.target);
      setRefocus(id);
    } else if (picked && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault();
      const next = STATUSES[STATUSES.indexOf(picked.target) + (e.key === "ArrowRight" ? 1 : -1)];
      if (!next) return;
      setKeyboard({ ...picked, target: next });
      handlers.onTarget(id, next);
    } else if (picked && e.key === "Escape") {
      e.preventDefault();
      setKeyboard(null);
      handlers.onCancel(id);
    }
  }

  return {
    pointer,
    keyboard,
    bind: (id: PreviewCardId, status: CardStatus) => ({
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => start(e, id, status),
      onKeyDown: (e: React.KeyboardEvent) => onKeyDown(e, id, status),
      // Sair do cartão no meio do movimento cancela.
      onBlur: () => {
        if (keyboard?.id === id) {
          setKeyboard(null);
          handlers.onCancel(id);
        }
      },
      onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    }),
  };
}
