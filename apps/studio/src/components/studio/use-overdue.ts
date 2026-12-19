"use client";

import { useMemo } from "react";
import { useCards } from "@/components/studio/cards-provider";
import { todayLocal } from "@/lib/cards/calendar";
import { overdueCount } from "@/lib/cards/today";

/** Quantas tarefas atrasadas existem agora (o número pequeno ao lado de "Hoje" no menu). */
export function useOverdueCount(): number {
  const { cards } = useCards();
  return useMemo(() => overdueCount(cards, todayLocal()), [cards]);
}
