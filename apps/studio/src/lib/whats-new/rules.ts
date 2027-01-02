/**
 * Regras das novidades: funções puras. O "já vi" mora em `user_metadata` do Auth, que o próprio usuário pode
 * alterar: é preferência de tela, NUNCA permissão. Valor estranho conta como "nunca viu".
 */
import { WHATS_NEW, type EntryId } from "@/lib/whats-new/entries";

/** Posição na lista (ordem das datas); -1 quando não é uma novidade conhecida. */
const position = (id: unknown) => WHATS_NEW.findIndex((entry) => entry.id === id);

export function isEntryId(id: unknown): id is EntryId {
  return position(id) >= 0;
}

export function readSeen(metadata: unknown): EntryId | null {
  const seen = (metadata as { whats_new_seen?: unknown } | null | undefined)?.whats_new_seen;
  return isEntryId(seen) ? seen : null;
}

/** Gravar nunca volta para uma novidade mais antiga (outra aba pode estar atrasada). */
export function advancesSeen(id: EntryId, seen: EntryId | null): boolean {
  return position(id) > position(seen);
}

/**
 * A novidade que o card mostra: só a mais recente, se ainda não foi vista e a conta foi criada antes dela.
 * `createdAt` é o `created_at` do Auth; sem ele não há card.
 */
export function pendingEntry(seen: EntryId | null, createdAt: string | undefined): EntryId | null {
  const latest = WHATS_NEW[WHATS_NEW.length - 1];
  if (!latest || seen === latest.id) return null;
  return Date.parse(createdAt ?? "") < Date.parse(latest.date) ? latest.id : null;
}

/** "28 de dezembro de 2026", no dia de Brasília (o da publicação), em qualquer fuso de quem lê. */
export function formatEntryDate(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(date));
}
