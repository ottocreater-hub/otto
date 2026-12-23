import { describe, expect, it } from "vitest";
import { createCrashLimit } from "./crash-limit";

function setup() {
  let time = 0;
  const limit = createCrashLimit(3, 60_000, () => time);
  return { limit, at: (value: number) => (time = value) };
}

describe("createCrashLimit", () => {
  it("recarrega 3 vezes em 1 minuto e depois pergunta", () => {
    const { limit, at } = setup();
    expect([0, 1000, 2000, 3000, 4000].map((t) => (at(t), limit.allow()))).toEqual([
      true,
      true,
      true,
      false,
      false,
    ]);
  });

  it("volta a recarregar quando a queda mais antiga sai do minuto", () => {
    const { limit, at } = setup();
    for (const t of [0, 1000, 2000]) {
      at(t);
      limit.allow();
    }
    at(59_999);
    expect(limit.allow()).toBe(false);
    at(60_000);
    expect(limit.allow()).toBe(true);
    expect(limit.allow()).toBe(false);
  });

  it("recomeça a contagem quando a pessoa manda tentar de novo", () => {
    const { limit } = setup();
    for (let i = 0; i < 3; i++) limit.allow();
    limit.reset();
    expect(limit.allow()).toBe(true);
  });
});
