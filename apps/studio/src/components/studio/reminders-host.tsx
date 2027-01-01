"use client";

import { useLocale, useTranslations } from "next-intl";
import { Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { BellDuotoneIcon } from "@/components/icons";
import { useCardUrl } from "@/components/studio/card-url";
import { useCards } from "@/components/studio/cards-provider";
import { PlatformIcon } from "@/components/studio/platform-icon";
import { Button } from "@/components/ui/button";
import { useMediaQuery } from "@/hooks/use-media-query";
import { notifySystem, useReminderEngine } from "@/hooks/use-reminders";
import { holdTitle } from "@/lib/reminders/notify";
import { isStale, type Reminder } from "@/lib/reminders/schedule";

/** Cartazes na tela ao mesmo tempo; os demais esperam. */
const SHOWN = 3;

/** O modo gravação está aberto? O cartaz espera fechar. */
function subscribeRecorder(listener: () => void): () => void {
  const timer = window.setInterval(listener, 500);
  return () => window.clearInterval(timer);
}
const isRecording = () => document.querySelector("[data-recorder]") !== null;

/**
 * Um toque "fora" de um painel o fecha, e o cartaz não conta. Tem de ser um ouvinte no próprio elemento: o
 * `stopPropagation` do React roda no `document`, o mesmo nó em que o painel escuta, e não o impede.
 */
function keepPanelsOpen(node: HTMLDivElement) {
  const stop = (event: Event) => event.stopPropagation();
  node.addEventListener("pointerdown", stop);
  return () => node.removeEventListener("pointerdown", stop);
}

/** Lembretes de publicação: relógio, aviso do computador, cartaz e título da janela. */
export function RemindersHost() {
  return (
    <Suspense fallback={null}>
      <Reminders />
    </Suspense>
  );
}

function Reminders() {
  const t = useTranslations("studio.reminders");
  const tToday = useTranslations("studio.today");
  const tCard = useTranslations("studio.card");
  const locale = useLocale();
  const { cards, state, refresh } = useCards();
  const { open, current } = useCardUrl();
  const phone = useMediaQuery("(width < 40rem)");
  const recording = useSyncExternalStore(subscribeRecorder, isRecording, () => false);
  const [queue, setQueue] = useState<Reminder[]>([]);
  /** Lembrete → id do toast na tela. Um id novo a cada vez: o sonner não reaproveita um já fechado. */
  const toasts = useRef(new Map<string, string>());
  const sequence = useRef(0);
  // Com o formulário de cartão novo aberto, trocar de cartão jogaria fora o que foi digitado.
  const writing = current === "new";

  const label = useCallback(
    (time: string) => {
      const [hour = 0, minute = 0] = time.split(":").map(Number);
      const clock = new Intl.DateTimeFormat(locale, {
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date(2000, 0, 1, hour, minute));
      return tToday("publishAt", { hour, time: clock });
    },
    [locale, tToday],
  );

  const drop = useCallback((key: string) => {
    setQueue((prev) => prev.filter((r) => r.key !== key));
  }, []);

  const openFrom = useRef({ open, writing, refresh });
  useEffect(() => {
    openFrom.current = { open, writing, refresh };
  }, [open, writing, refresh]);

  const notify = useCallback(
    (reminder: Reminder) => {
      // Um cartaz por cartão: o novo substitui o anterior.
      setQueue((prev) => [...prev.filter((r) => r.card.id !== reminder.card.id), reminder]);
      // Com a janela escondida a lista pode estar velha, e o cartaz se compara com ela.
      void openFrom.current.refresh();
      notifySystem({
        title: label(reminder.time),
        body: reminder.card.title || tCard("noTitle"),
        tag: reminder.key,
        // Escrevendo um cartão novo ou gravando: o clique só traz a janela.
        onClick: () => {
          if (openFrom.current.writing || isRecording()) return;
          drop(reminder.key);
          openFrom.current.open(reminder.card.id);
        },
      });
    },
    [drop, label, tCard],
  );

  const { on } = useReminderEngine({ cards, ready: state === "ready", refresh, notify });

  // Desligou, publicou, apagou ou remarcou: o cartaz sai.
  const live = on ? queue.filter((r) => !isStale(r, cards)) : [];
  const shown = recording ? [] : live.slice(0, SHOWN);
  const titled = live[0] ? label(live[0].time) : null;

  useEffect(() => {
    const wanted = new Set(shown.map((r) => r.key));
    for (const [key, id] of toasts.current) {
      if (wanted.has(key)) continue;
      toast.dismiss(id);
      toasts.current.delete(key);
    }
    for (const reminder of shown) {
      const card = cards.find((c) => c.id === reminder.card.id);
      if (!card) continue;
      let id = toasts.current.get(reminder.key);
      if (!id) {
        id = `reminder:${(sequence.current += 1)}`;
        toasts.current.set(reminder.key, id);
      }
      toast.custom(
        () => (
          <div
            role="alert"
            // Com um painel aberto a página fica sem toque: o cartaz pede o toque de volta.
            ref={keepPanelsOpen}
            className="pointer-events-auto flex w-full gap-3 rounded-[16px] border border-border bg-popover p-4 text-popover-foreground shadow-float"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-primary">
              <BellDuotoneIcon aria-hidden="true" className="size-[22px]" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{label(reminder.time)}</p>
              <p className="mt-0.5 flex gap-1.5 text-sm text-muted-foreground">
                <PlatformIcon platform={card.platform} className="mt-[3px] size-[13px] shrink-0" />
                <span className="line-clamp-2 wrap-anywhere">{card.title || tCard("noTitle")}</span>
              </p>
              <div className="mt-3 flex gap-2">
                <Button
                  type="button"
                  size="sm"

                  disabled={writing}
                  onClick={() => {
                    drop(reminder.key);
                    open(card.id);
                  }}
                >
                  {t("open")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"

                  onClick={() => drop(reminder.key)}
                >
                  {t("close")}
                </Button>
              </div>
            </div>
          </div>
        ),
        {
          id,
          duration: Infinity,
          dismissible: false,
          position: phone ? "top-center" : "bottom-right",
          style: phone ? undefined : { width: 380 },
        },
      );
    }
  });

  useEffect(() => {
    const ids = toasts.current;
    return () => {
      for (const id of ids.values()) toast.dismiss(id);
      ids.clear();
    };
  }, []);

  useEffect(() => {
    if (!titled) return;
    return holdTitle(document, titled, (changed) => {
      const observer = new MutationObserver(changed);
      observer.observe(document.head, { subtree: true, childList: true, characterData: true });
      return () => observer.disconnect();
    });
  }, [titled]);

  return null;
}
