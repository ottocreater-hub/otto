import { AuthSessionMissingError } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = { getUser: vi.fn(), signOut: vi.fn() };
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth }) }));

import { GET } from "./route";

const request = () => new NextRequest("http://localhost:3000/auth/session-expired?x=1");
const location = (r: Response) => new URL(r.headers.get("location") ?? "", "http://localhost:3000");

describe("GET /auth/session-expired", () => {
  beforeEach(() => {
    auth.getUser.mockReset();
    auth.signOut.mockReset().mockResolvedValue({ error: null });
  });

  it("usuário apagado (user_not_found): limpa a sessão local e vai para /login", async () => {
    auth.getUser.mockResolvedValue({
      data: { user: null },
      error: { code: "user_not_found", status: 403 },
    });
    const response = await GET(request());
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(response.status).toBe(307);
    expect(location(response).pathname).toBe("/login");
    expect(location(response).search).toBe("");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("sem sessão nenhuma também termina em /login", async () => {
    auth.getUser.mockResolvedValue({
      data: { user: null },
      error: { code: "session_not_found", status: 401 },
    });
    const response = await GET(request());
    expect(location(response).pathname).toBe("/login");
    expect(auth.signOut).toHaveBeenCalledOnce();
  });

  it("sessão encerrada em outro aparelho (AuthSessionMissingError) vai para /login", async () => {
    auth.getUser.mockResolvedValue({ data: { user: null }, error: new AuthSessionMissingError() });
    const response = await GET(request());
    expect(response.status).toBe(307);
    expect(location(response).pathname).toBe("/login");
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("sessão válida NÃO é deslogada por um GET: volta para o dashboard", async () => {
    auth.getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    const response = await GET(request());
    expect(auth.signOut).not.toHaveBeenCalled();
    expect(location(response).pathname).toBe("/today");
  });

  it.each([
    { name: "5xx do Auth", error: { code: "unexpected_failure", status: 500 } },
    { name: "rede fora do ar", error: { status: 0 } },
  ])("falha passageira ($name) não desloga: 503", async ({ error }) => {
    auth.getUser.mockResolvedValue({ data: { user: null }, error });
    const response = await GET(request());
    expect(response.status).toBe(503);
    expect(auth.signOut).not.toHaveBeenCalled();
    expect(await response.json()).toEqual({ code: "auth_unavailable" });
  });

  it("exceção ao falar com o Auth: 503, sem deslogar", async () => {
    auth.getUser.mockRejectedValue(new Error("boom"));
    const response = await GET(request());
    expect(response.status).toBe(503);
    expect(auth.signOut).not.toHaveBeenCalled();
  });
});

describe("GET /auth/session-expired com pedido do aplicativo", () => {
  const pending = `/desktop/authorize?state=${"s".repeat(43)}&code_challenge=${"c".repeat(43)}`;

  it("guarda o pedido nos cookies, para sobreviver à ida ao provedor", async () => {
    auth.getUser.mockReset().mockResolvedValue({ data: { user: null }, error: null });
    auth.signOut.mockReset().mockResolvedValue({ error: null });
    const response = await GET(
      new NextRequest(
        `http://localhost:3000/auth/session-expired?next=${encodeURIComponent(pending)}`,
      ),
    );
    const cookies = response.headers.get("set-cookie");
    expect(cookies).toContain("otto-desktop-next=");
    expect(cookies).toContain("otto-desktop-seen=1");
  });
});
