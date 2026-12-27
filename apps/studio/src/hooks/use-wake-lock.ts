"use client";

import { useEffect, useState } from "react";

type Sentinel = { release: () => Promise<void> };
export type WakeEnv = {
  wakeLock?: { request: (type: "screen") => Promise<Sentinel> };
  document: Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">;
};

/**
 * Mantém a tela ligada até a função devolvida ser chamada. O sistema solta o pedido quando a aba some,
 * então ele é refeito na volta. `onAvailable(false)`: o aparelho não sabe ou não deixa.
 */
export function keepScreenOn(env: WakeEnv, onAvailable: (available: boolean) => void): () => void {
  const { wakeLock, document } = env;
  if (!wakeLock) {
    onAvailable(false);
    return () => {};
  }
  let closed = false;
  let sentinel: Sentinel | null = null;
  const release = (lock: Sentinel | null) => void lock?.release().catch(() => {});

  async function request() {
    if (document.visibilityState !== "visible") return;
    try {
      const next = await wakeLock!.request("screen");
      // O modo fechou enquanto o aparelho ainda respondia.
      if (closed) return release(next);
      release(sentinel);
      sentinel = next;
      onAvailable(true);
    } catch {
      if (!closed) onAvailable(false);
    }
  }
  const onVisibility = () => void request();

  document.addEventListener("visibilitychange", onVisibility);
  void request();
  return () => {
    closed = true;
    document.removeEventListener("visibilitychange", onVisibility);
    release(sentinel);
    sentinel = null;
  };
}

/** Enquanto o componente existir, a tela fica ligada. Devolve `false` quando não dá para garantir. */
export function useWakeLock(): boolean {
  const [available, setAvailable] = useState(true);
  useEffect(() => keepScreenOn({ wakeLock: navigator.wakeLock, document }, setAvailable), []);
  return available;
}
