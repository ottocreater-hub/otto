"use client";

import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

/** Dentro do aplicativo de computador? `false` no servidor e na hidratação. Só muda comportamento, nunca acesso. */
export function useDesktop(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => document.documentElement.dataset.desktop !== undefined,
    () => false,
  );
}
