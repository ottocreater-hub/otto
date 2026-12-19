import { describe, expect, it } from "vitest";
import { createRateLimiter } from "./rate-limit";

describe("createRateLimiter", () => {
  it("bloqueia depois do limite e libera quando a janela passa", () => {
    let now = 0;
    const limiter = createRateLimiter({ limit: 3, windowMs: 10_000, now: () => now });

    expect(limiter.check("a")).toEqual({ ok: true });
    now += 1000;
    expect(limiter.check("a")).toEqual({ ok: true });
    now += 1000;
    expect(limiter.check("a")).toEqual({ ok: true });
    now += 1000;
    // 1ª tentativa foi em t=0, volta a valer em t=10000: faltam 7 s.
    expect(limiter.check("a")).toEqual({ ok: false, retryAfterSeconds: 7 });

    now = 10_000;
    expect(limiter.check("a")).toEqual({ ok: true });
  });

  it("chaves são independentes", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: () => 0 });
    expect(limiter.check("a").ok).toBe(true);
    expect(limiter.check("a").ok).toBe(false);
    expect(limiter.check("b").ok).toBe(true);
  });

  it("tentativas bloqueadas não estendem a janela", () => {
    let now = 0;
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: () => now });
    limiter.check("a");
    for (let i = 0; i < 5; i++) {
      now += 100;
      limiter.check("a");
    }
    now = 1000;
    expect(limiter.check("a").ok).toBe(true);
  });

  it("varre chaves vencidas ao passar do teto, sem crescer sem limite", () => {
    let now = 0;
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, maxKeys: 5, now: () => now });
    for (let i = 0; i < 5; i++) limiter.check(`u${i}`);
    now = 5000;
    for (let i = 5; i < 12; i++) expect(limiter.check(`u${i}`).ok).toBe(true);
  });
});
