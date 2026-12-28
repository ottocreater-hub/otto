"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getCardsClient } from "@/lib/cards/client";
import { createReminderCheck, VISIBLE_LOCK } from "@/lib/reminders/engine";
import {
  canNotify,
  deviceOf,
  REMINDER_APP_VERSION,
  reminderState,
  sendTestNotification,
  shouldAsk,
  showSystemNotification,
  type Device,
  type Permission,
  type ReminderState,
  type SystemNotice,
} from "@/lib/reminders/notify";
import {
  createPreferenceStore,
  OFF,
  PREFERENCE_KEY,
  type PreferenceSnapshot,
} from "@/lib/reminders/preference";
import type { Reminder, ReminderCard, ReminderOffset } from "@/lib/reminders/schedule";

export { REMINDER_APP_VERSION, type ReminderState, type ReminderOffset };

const CHECK_MS = 30_000;
/** Janela escondida: a busca normal para, então o lembrete relê os cartões de tempos em tempos. */
const HIDDEN_REFRESH_MS = 5 * 60_000;
const FETCH_TIMEOUT_MS = 8_000;

const store = createPreferenceStore(() => window.localStorage);
const SERVER_SNAPSHOT: PreferenceSnapshot = { ...OFF, saveFailed: false };
const NO_DEVICE: Device = { mobile: false, appVersion: null, mac: false };

function subscribe(listener: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === PREFERENCE_KEY) store.reload();
  };
  window.addEventListener("storage", onStorage);
  const stop = store.subscribe(listener);
  return () => {
    window.removeEventListener("storage", onStorage);
    stop();
  };
}

const usePreference = () =>
  useSyncExternalStore(
    subscribe,
    () => store.get(),
    () => SERVER_SNAPSHOT,
  );

const currentDevice = () => deviceOf(navigator.userAgent, navigator.maxTouchPoints);
const currentPermission = (): Permission =>
  typeof Notification === "undefined" ? null : Notification.permission;

/** A pessoa pode mudar a permissão nos ajustes: relê quando a janela volta. */
function subscribePermission(listener: () => void): () => void {
  window.addEventListener("focus", listener);
  return () => window.removeEventListener("focus", listener);
}

/** Para o diálogo "Lembretes" e a linha do cartão. A escolha é a mesma em toda a página e entre abas. */
export function useReminderSettings() {
  const { on, offset, saveFailed } = usePreference();
  const hydrated = useSyncExternalStore(
    subscribePermission,
    () => true,
    () => false,
  );
  const permission = useSyncExternalStore(subscribePermission, currentPermission, () => null);
  const [asking, setAsking] = useState(false);
  const device = hydrated ? currentDevice() : NO_DEVICE;

  const setOn = useCallback((next: boolean) => {
    store.set({ on: next });
    // O pedido sai só daqui, dentro do clique.
    if (!next || !shouldAsk(currentDevice(), currentPermission())) return;
    setAsking(true);
    void Notification.requestPermission()
      .catch(() => {})
      .finally(() => setAsking(false));
  }, []);

  const setOffset = useCallback((next: ReminderOffset) => store.set({ offset: next }), []);

  const sendTest = useCallback(
    async (content: { title: string; body: string }): Promise<"sent" | "failed"> => {
      try {
        if (shouldAsk(currentDevice(), currentPermission())) {
          await Notification.requestPermission();
        }
        if (!canNotify(currentDevice(), currentPermission())) return "failed";
        return await sendTestNotification(Notification, content);
      } catch {
        return "failed";
      }
    },
    [],
  );

  const state: ReminderState = reminderState(device, { on, asking, permission });
  return { on, offset, setOn, setOffset, state, saveFailed, sendTest };
}

/** O aviso do computador, quando este aparelho deixa. */
export function notifySystem(notice: SystemNotice): void {
  if (canNotify(currentDevice(), currentPermission())) {
    showSystemNotification(Notification, notice);
  }
}

async function fetchReminderCards(ids: string[]): Promise<ReminderCard[] | null> {
  const { data, error } = await getCardsClient()
    .from("content_cards")
    .select("id,title,platform,status,scheduled_date,scheduled_time")
    .in("id", ids)
    .abortSignal(AbortSignal.timeout(FETCH_TIMEOUT_MS));
  return error || !data ? null : (data as unknown as ReminderCard[]);
}

/** Segura a trava de "há uma aba na frente" enquanto esta estiver visível. */
function holdWhileVisible(locks: LockManager): () => void {
  let release: (() => void) | null = null;
  const update = () => {
    const visible = document.visibilityState === "visible";
    if (visible && !release) {
      let done = () => {};
      const held = new Promise<void>((resolve) => (done = resolve));
      release = done;
      void locks.request(VISIBLE_LOCK, { mode: "shared" }, () => held);
    } else if (!visible && release) {
      release();
      release = null;
    }
  };
  update();
  document.addEventListener("visibilitychange", update);
  return () => {
    document.removeEventListener("visibilitychange", update);
    release?.();
  };
}

/** Relógio do lembrete. Só funciona com a página aberta; chama `notify` uma vez por lembrete, numa aba só. */
export function useReminderEngine({
  cards,
  ready,
  refresh,
  notify,
}: {
  cards: readonly ReminderCard[];
  ready: boolean;
  refresh: () => Promise<void>;
  notify: (reminder: Reminder) => void;
}): { on: boolean } {
  const { on } = usePreference();
  const latest = useRef({ cards, notify, refresh });
  useEffect(() => {
    latest.current = { cards, notify, refresh };
  }, [cards, notify, refresh]);

  useEffect(() => {
    if (!on || !ready) return;
    const locks = "locks" in navigator ? navigator.locks : undefined;
    const check = createReminderCheck({
      cards: () => latest.current.cards,
      preference: () => store.get(),
      now: () => Date.now(),
      fetchCards: fetchReminderCards,
      storage: {
        getItem: (key) => window.localStorage.getItem(key),
        setItem: (key, value) => window.localStorage.setItem(key, value),
      },
      locks,
      hidden: () => document.visibilityState !== "visible",
      notify: (reminder) => latest.current.notify(reminder),
    });
    const run = () => void check().catch(() => {});
    const stopHolding = locks ? holdWhileVisible(locks) : () => {};
    run();
    const clock = window.setInterval(run, CHECK_MS);
    const refetch = window.setInterval(() => {
      if (document.visibilityState !== "visible") void latest.current.refresh();
    }, HIDDEN_REFRESH_MS);
    document.addEventListener("visibilitychange", run);
    return () => {
      window.clearInterval(clock);
      window.clearInterval(refetch);
      document.removeEventListener("visibilitychange", run);
      stopHolding();
    };
  }, [on, ready]);

  return { on };
}
