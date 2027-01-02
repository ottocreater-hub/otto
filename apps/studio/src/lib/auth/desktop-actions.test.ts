import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = { signOut: vi.fn(), getUser: vi.fn() };
const rpc = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth, rpc }) }));
const jar = { set: vi.fn(), delete: vi.fn() };
vi.mock("next/headers", () => ({ cookies: async () => jar }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));

import { authorizeDesktop, switchAccount } from "./desktop-actions";

const state = "s".repeat(43);
const challenge = "c".repeat(43);
const path = `/desktop/authorize?state=${state}&code_challenge=${challenge}`;

function form(values: Record<string, string> = { state, code_challenge: challenge }): FormData {
  const data = new FormData();
  data.set("account", "conta-a");
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const idle = { status: "idle" } as const;

beforeEach(() => {
  vi.clearAllMocks();
  auth.getUser.mockResolvedValue({ data: { user: { id: "conta-a" } } });
});

describe("authorizeDesktop", () => {
  it("cria o código e devolve o retorno fixo do app", async () => {
    rpc.mockResolvedValueOnce({ data: { status: "ok", code: "abc" }, error: null });
    await expect(authorizeDesktop(idle, form())).resolves.toEqual({
      status: "ready",
      url: `otto://auth/callback?code=abc&state=${state}`,
    });
    expect(rpc).toHaveBeenCalledWith("create_desktop_login_code", { p_challenge: challenge });
    expect(jar.delete).toHaveBeenCalledWith("otto-desktop-next");
  });

  it("ignora endereço de retorno que venha no formulário", async () => {
    rpc.mockResolvedValueOnce({ data: { status: "ok", code: "abc" }, error: null });
    const data = form({ state, code_challenge: challenge, redirect_uri: "https://evil.test" });
    const result = await authorizeDesktop(idle, data);
    expect(result).toMatchObject({ url: expect.stringMatching(/^otto:\/\/auth\/callback\?/) });
  });

  it("não chama o banco com pedido fora do formato", async () => {
    const result = await authorizeDesktop(idle, form({ state: "x", code_challenge: challenge }));
    expect(result).toEqual({ status: "error", code: "failed" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("mostra o limite e a falha", async () => {
    rpc.mockResolvedValueOnce({ data: { status: "rate_limited" }, error: null });
    await expect(authorizeDesktop(idle, form())).resolves.toEqual({
      status: "error",
      code: "rate_limited",
    });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "XX000" } });
    await expect(authorizeDesktop(idle, form())).resolves.toEqual({
      status: "error",
      code: "failed",
    });
  });

  it("sessão encerrada volta ao login sem perder o pedido", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "28000" } });
    await expect(authorizeDesktop(idle, form())).rejects.toThrow(
      `REDIRECT:/login?next=${encodeURIComponent(path)}`,
    );
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });
});

describe("authorizeDesktop com a conta trocada", () => {
  it("botão de outra conta não cria código: a tela volta com a de agora", async () => {
    auth.getUser.mockResolvedValue({ data: { user: { id: "conta-b" } } });
    await expect(authorizeDesktop(idle, form())).rejects.toThrow(`REDIRECT:${path}`);
    expect(rpc).not.toHaveBeenCalled();
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it("sem usuário não cria código e volta ao login com o pedido", async () => {
    auth.getUser.mockResolvedValue({ data: { user: null } });
    await expect(authorizeDesktop(idle, form())).rejects.toThrow(
      `REDIRECT:/login?next=${encodeURIComponent(path)}`,
    );
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("switchAccount", () => {
  it("sai só neste navegador e volta ao login com o pedido", async () => {
    await expect(switchAccount(form())).rejects.toThrow(
      `REDIRECT:/login?next=${encodeURIComponent(path)}`,
    );
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(jar.set).toHaveBeenCalledWith("otto-desktop-next", path, expect.anything());
  });
});
