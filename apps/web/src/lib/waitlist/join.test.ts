import { afterEach, describe, expect, it, vi } from "vitest";
import { createRateLimiter } from "@/lib/api/rate-limit";
import { handleJoinWaitlist, type JoinWaitlistDeps } from "./join";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

function setup(overrides: Partial<JoinWaitlistDeps> = {}) {
  const rpc = vi.fn<JoinWaitlistDeps["rpc"]>(async () => ({ error: null }));
  const deps: JoinWaitlistDeps = {
    headers: new Headers({ "cf-connecting-ip": "203.0.113.7" }),
    ipLimiter: createRateLimiter({ limit: 5, windowMs: 600_000 }),
    globalLimiter: createRateLimiter({ limit: 60, windowMs: 60_000 }),
    rpc,
    trustedIpHeader: "cf-connecting-ip",
    ...overrides,
  };
  return { deps, rpc };
}

afterEach(() => vi.restoreAllMocks());

describe("handleJoinWaitlist", () => {
  it("devolve a mesma resposta para e-mail novo, repetido e com teto atingido", async () => {
    // No banco os três casos terminam igual: a função não devolve nada e não erra.
    const { deps, rpc } = setup();
    const novo = await handleJoinWaitlist(form({ email: "novo@b16.test" }), deps);
    const repetido = await handleJoinWaitlist(form({ email: "novo@b16.test" }), deps);
    const tetoOuConta = await handleJoinWaitlist(form({ email: "Outro@B16.test " }), deps);

    expect(novo).toEqual({ status: "success" });
    expect(repetido).toEqual(novo);
    expect(tetoOuConta).toEqual(novo);
    expect(rpc).toHaveBeenCalledTimes(3);
    expect(rpc.mock.calls[2]?.[0]).toBe("outro@b16.test");
  });

  it("a isca preenchida devolve o mesmo sucesso e não grava nada", async () => {
    const { deps, rpc } = setup();
    const ok = await handleJoinWaitlist(form({ email: "a@b16.test" }), deps);
    const bot = await handleJoinWaitlist(
      form({ email: "a@b16.test", website: "http://spam" }),
      deps,
    );

    expect(bot).toEqual(ok);
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("e-mail inválido vira erro de campo, sem chamar o banco nem gastar limite", async () => {
    const { deps, rpc } = setup();
    for (const email of ["", "x", "a@", "a@@b.c"]) {
      const state = await handleJoinWaitlist(form({ email }), deps);
      expect(state.status).toBe("error");
      expect(state.fieldErrors?.email).toBeDefined();
    }
    expect(rpc).not.toHaveBeenCalled();
    expect(deps.ipLimiter.check("203.0.113.7").ok).toBe(true);
  });

  it("limite por IP: o 6º pedido em 10 min recebe a mensagem de limite", async () => {
    const { deps, rpc } = setup();
    for (let i = 0; i < 5; i++) {
      expect((await handleJoinWaitlist(form({ email: `p${i}@b16.test` }), deps)).status).toBe(
        "success",
      );
    }
    const sixth = await handleJoinWaitlist(form({ email: "p6@b16.test" }), deps);

    expect(sixth).toEqual({ status: "error", code: "rate_limited", email: "p6@b16.test" });
    expect(sixth).not.toHaveProperty("message");
    expect(rpc).toHaveBeenCalledTimes(5);
  });

  it("limite global: IPs diferentes (forjados) não passam do teto de 60/min", async () => {
    const { deps, rpc } = setup({
      globalLimiter: createRateLimiter({ limit: 3, windowMs: 60_000 }),
    });
    for (let i = 0; i < 5; i++) {
      deps.headers = new Headers({ "cf-connecting-ip": `203.0.113.${i + 1}` });
      await handleJoinWaitlist(form({ email: `g${i}@b16.test` }), deps);
    }
    expect(rpc).toHaveBeenCalledTimes(3);
  });

  it("erro 22023 do banco vira o mesmo erro de campo", async () => {
    const { deps } = setup({ rpc: async () => ({ error: { code: "22023" } }) });
    const state = await handleJoinWaitlist(form({ email: "a@b16.test" }), deps);
    expect(state).toMatchObject({
      status: "error",
      fieldErrors: { email: "invalid_email" },
    });
  });

  it("falha do banco: só o código, sem texto do servidor e sem o e-mail no log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { deps } = setup({
      rpc: async () => ({
        error: { code: "XX000", message: "boom segredo@interno" } as { code?: string },
      }),
    });
    const state = await handleJoinWaitlist(form({ email: "pessoa@b16.test" }), deps);

    expect(state).toEqual({ status: "error", code: "waitlist_failed", email: "pessoa@b16.test" });
    expect(JSON.stringify(state)).not.toMatch(/boom|segredo/);
    const logged = log.mock.calls.map((call) => String(call[0])).join("\n");
    expect(logged).toContain("rpc_failed");
    expect(logged).not.toContain("pessoa@b16.test");
    expect(logged).not.toMatch(/boom|segredo/);
  });

  it("exceção ao chamar o banco: só o código e log sem e-mail", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { deps } = setup({
      rpc: async () => {
        throw new Error("falha de rede para pessoa@b16.test");
      },
    });
    const state = await handleJoinWaitlist(form({ email: "pessoa@b16.test" }), deps);

    expect(state).toEqual({ status: "error", code: "waitlist_failed", email: "pessoa@b16.test" });
    expect(log.mock.calls.map((call) => String(call[0])).join("\n")).not.toContain(
      "pessoa@b16.test",
    );
  });
});
