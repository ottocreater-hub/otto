/**
 * A escolha do lembrete, uma por aparelho. Se o navegador não deixar guardar, vale enquanto a página estiver aberta.
 */
import { DEFAULT_OFFSET, OFFSETS, type ReminderOffset, type ReminderPreference } from "./schedule";

export const PREFERENCE_KEY = "otto.reminders";
export const OFF: ReminderPreference = { on: false, offset: DEFAULT_OFFSET };

const isOffset = (value: unknown): value is ReminderOffset =>
  (OFFSETS as readonly unknown[]).includes(value);

export function parsePreference(raw: string | null): ReminderPreference {
  try {
    const value: unknown = JSON.parse(raw ?? "null");
    if (typeof value !== "object" || value === null) return OFF;
    const { v, on, offset } = value as { v?: unknown; on?: unknown; offset?: unknown };
    if (v !== 1) return OFF;
    return { on: on === true, offset: isOffset(offset) ? offset : DEFAULT_OFFSET };
  } catch {
    return OFF;
  }
}

export type PreferenceSnapshot = ReminderPreference & { saveFailed: boolean };

type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;

export function createPreferenceStore(storage: () => Storage) {
  const listeners = new Set<() => void>();
  let snapshot: PreferenceSnapshot | null = null;

  const read = (): PreferenceSnapshot => {
    let raw: string | null = null;
    try {
      raw = storage().getItem(PREFERENCE_KEY);
    } catch {
      /* sem armazenamento: fica o padrão */
    }
    return { ...parsePreference(raw), saveFailed: false };
  };
  const emit = () => listeners.forEach((listener) => listener());

  return {
    get(): PreferenceSnapshot {
      snapshot ??= read();
      return snapshot;
    },
    set(change: Partial<ReminderPreference>): void {
      const { on, offset } = { ...this.get(), ...change };
      let saveFailed = false;
      try {
        storage().setItem(PREFERENCE_KEY, JSON.stringify({ v: 1, on, offset }));
      } catch {
        saveFailed = true;
      }
      snapshot = { on, offset, saveFailed };
      emit();
    },
    /** Outra aba mudou a escolha. */
    reload(): void {
      snapshot = read();
      emit();
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
