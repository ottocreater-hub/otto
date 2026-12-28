"use client";

import { useSyncExternalStore } from "react";

function subscribe(listener: () => void): () => void {
  const timer = window.setInterval(listener, 15_000);
  return () => window.clearInterval(timer);
}

const now = () => new Date().toTimeString().slice(0, 5);

/** O relógio em "HH:MM", para marcar a hora que já passou. No servidor, meia-noite: nada passou ainda. */
export function useNowTime(): string {
  return useSyncExternalStore(subscribe, now, () => "00:00");
}
