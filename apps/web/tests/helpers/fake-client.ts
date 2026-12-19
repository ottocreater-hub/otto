import { vi } from "vitest";
import type { DinoClient } from "@/lib/api/session";

export type FakeResult = {
  data: unknown;
  error: { message?: string; code?: string } | null;
};

export const ok = (data: unknown): FakeResult => ({ data, error: null });
export const fail = (message: string, code?: string): FakeResult => ({
  data: null,
  error: { message, code },
});

export interface FakeClientOptions {
  /** `null` simula request sem sessão válida. */
  user?: { id: string } | null;
  /** Resultado de cada tabela (`from(table)...`). Sem entrada: sem linha visível (RLS). */
  tables?: Record<string, FakeResult>;
  rpc?: Record<string, FakeResult>;
  signedUrl?: { data: { signedUrl: string } | null; error: { message: string } | null };
  /** Registro compartilhado da ordem das chamadas (para provar a ordem da rota). */
  events?: string[];
}

/** Client Supabase falso: só o que as rotas usam, com spies. Não prova RLS (isso é do pgTAP e do teste de integração). */
export function createFakeClient(options: FakeClientOptions = {}) {
  const events = options.events ?? [];
  const user = options.user === undefined ? { id: "user-a" } : options.user;

  const getUser = vi.fn(async () => {
    events.push("getUser");
    return user
      ? { data: { user }, error: null }
      : { data: { user: null }, error: { message: "x" } };
  });

  const builders: { table: string; calls: [string, unknown[]][] }[] = [];
  const from = vi.fn((table: string) => {
    events.push(`from:${table}`);
    const record = { table, calls: [] as [string, unknown[]][] };
    builders.push(record);
    const result = options.tables?.[table] ?? ok(null);
    const chain: Record<string, unknown> = {};
    for (const method of ["select", "insert", "eq", "order"]) {
      chain[method] = (...args: unknown[]) => {
        record.calls.push([method, args]);
        return chain;
      };
    }
    for (const method of ["single", "maybeSingle"]) {
      chain[method] = async (...args: unknown[]) => {
        record.calls.push([method, args]);
        return result;
      };
    }
    return chain;
  });

  const rpc = vi.fn(async (name: string, args: unknown) => {
    events.push(`rpc:${name}`);
    void args;
    return options.rpc?.[name] ?? ok(null);
  });

  const createSignedUrl = vi.fn(async (path: string, ttl: number) => {
    events.push("storage:signed");
    void path;
    void ttl;
    return (
      options.signedUrl ?? { data: { signedUrl: "http://signed.test/x?token=abc" }, error: null }
    );
  });
  const storageFrom = vi.fn(() => ({ createSignedUrl }));

  const client = {
    auth: { getUser },
    from,
    rpc,
    storage: { from: storageFrom },
  } as unknown as DinoClient;

  return { client, getUser, from, rpc, createSignedUrl, storageFrom, builders, events };
}

/** Request JSON para as rotas. */
export function jsonRequest(body: unknown, init: RequestInit = {}): Request {
  return new Request("http://localhost/api/test", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
    ...init,
  });
}
