"use client";

import { useSyncExternalStore } from "react";
import { getCardsClient } from "@/lib/cards/client";
import { isConnected, TOKEN_COLUMNS, type ApiTokenRow } from "@/lib/cards/tokens";

const TOKENS_CHANGED = "otto:tokens-changed";

/** O /connect chama isto depois de criar ou revogar um token: a barra lateral relê na hora. */
export function notifyTokensChanged(): void {
  window.dispatchEvent(new Event(TOKENS_CHANGED));
}

// Uma leitura só para a tela toda: menu, barra lateral e telas vazias veem a mesma resposta.
let connected: boolean | null = null;
const listeners = new Set<() => void>();
let stop: (() => void) | null = null;

function publish(next: boolean) {
  if (next === connected) return;
  connected = next;
  listeners.forEach((listener) => listener());
}

function start(): () => void {
  let alive = true;
  async function load() {
    if (document.visibilityState !== "visible") return;
    const response = await getCardsClient().from("api_tokens").select(TOKEN_COLUMNS);
    if (!alive) return;
    // Sem leitura nenhuma até agora, vale "não": o caminho para conectar nunca some.
    if (response.error || !response.data) return publish(connected ?? false);
    publish(isConnected(response.data as unknown as ApiTokenRow[]));
  }
  const reload = () => void load().catch(() => alive && publish(connected ?? false));
  reload();
  const timer = window.setInterval(reload, 30_000);
  window.addEventListener(TOKENS_CHANGED, reload);
  document.addEventListener("visibilitychange", reload);
  return () => {
    alive = false;
    window.clearInterval(timer);
    window.removeEventListener(TOKENS_CHANGED, reload);
    document.removeEventListener("visibilitychange", reload);
  };
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  stop ??= start();
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    stop?.();
    stop = null;
    // ninguém olhando (saiu da conta): a próxima leitura começa do zero
    connected = null;
  };
}

/**
 * Há algum token ativo que já foi usado? `null` enquanto não se sabe, para nada piscar. Relê a cada 30 s com a aba
 * visível. Só lê id/datas, nunca o token.
 */
export function useConnected(): boolean | null {
  return useSyncExternalStore(
    subscribe,
    () => connected,
    () => null,
  );
}
