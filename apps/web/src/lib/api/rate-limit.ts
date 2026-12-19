/**
 * Rate limit por chave (usuário) em janela deslizante, em memória.
 *
 * Limitação conhecida: o estado vive no processo. Com várias instâncias da web, o limite efetivo
 * é N vezes maior. Na semana 1 (uma instância) basta; antes de escalar, trocar por contador no
 * banco ou em Redis. O objetivo aqui é impedir que um usuário logado use `POST /api/projects`
 * para encher o threadpool do `dns.lookup` (plano 7.6, item 5).
 */
export type RateLimitResult = { ok: true } | { ok: false; retryAfterSeconds: number };

export interface RateLimiter {
  check(key: string): RateLimitResult;
}

export interface RateLimiterOptions {
  limit: number;
  windowMs: number;
  /** Relógio injetável para teste. */
  now?: () => number;
  /** Teto de chaves guardadas; ao passar, as janelas vencidas são varridas. */
  maxKeys?: number;
}

export function createRateLimiter(options: RateLimiterOptions): RateLimiter {
  const { limit, windowMs } = options;
  const now = options.now ?? Date.now;
  const maxKeys = options.maxKeys ?? 10_000;
  const hits = new Map<string, number[]>();

  function sweep(at: number) {
    for (const [key, times] of hits) {
      const last = times[times.length - 1];
      if (last === undefined || at - last >= windowMs) hits.delete(key);
    }
  }

  return {
    check(key) {
      const at = now();
      if (hits.size >= maxKeys) sweep(at);

      const recent = (hits.get(key) ?? []).filter((time) => at - time < windowMs);
      if (recent.length >= limit) {
        const oldest = recent[0] ?? at;
        hits.set(key, recent);
        return {
          ok: false,
          retryAfterSeconds: Math.max(1, Math.ceil((oldest + windowMs - at) / 1000)),
        };
      }
      recent.push(at);
      hits.set(key, recent);
      return { ok: true };
    },
  };
}

/** `POST /api/projects`: 10 tentativas por usuário a cada minuto (conta também as recusadas). */
export const projectCreateLimiter = createRateLimiter({ limit: 10, windowMs: 60_000 });
