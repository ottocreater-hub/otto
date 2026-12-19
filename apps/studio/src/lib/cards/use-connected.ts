"use client";

import { useEffect, useState } from "react";
import { getCardsClient } from "@/lib/cards/client";
import { isConnected, TOKEN_COLUMNS, type ApiTokenRow } from "@/lib/cards/tokens";

const TOKENS_CHANGED = "dino:tokens-changed";

/** O /connect chama isto depois de criar ou revogar um token: a barra lateral relê na hora. */
export function notifyTokensChanged(): void {
  window.dispatchEvent(new Event(TOKENS_CHANGED));
}

/** Há algum token ativo que já foi usado? Relê a cada 30 s com a aba visível. Só lê id/datas, nunca o token. */
export function useConnected(): boolean {
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    let alive = true;
    async function load() {
      if (document.visibilityState !== "visible") return;
      const { data, error } = await getCardsClient().from("api_tokens").select(TOKEN_COLUMNS);
      if (!alive || error || !data) return;
      setConnected(isConnected(data as unknown as ApiTokenRow[]));
    }
    void load();
    const timer = window.setInterval(() => void load(), 30_000);
    const onChanged = () => void load();
    window.addEventListener(TOKENS_CHANGED, onChanged);
    return () => {
      alive = false;
      window.removeEventListener(TOKENS_CHANGED, onChanged);
      window.clearInterval(timer);
    };
  }, []);
  return connected;
}
