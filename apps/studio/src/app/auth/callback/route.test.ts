import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = { exchangeCodeForSession: vi.fn(), verifyOtp: vi.fn() };
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth }) }));

import { GET, HEAD } from "./route";

const call = (query: string, cookie?: string) =>
  GET(
    new NextRequest(`http://localhost:3103/auth/callback${query}`, {
      headers: cookie ? { cookie } : undefined,
    }),
  );
const location = (response: Response) => new URL(response.headers.get("location")!);

beforeEach(() => {
  auth.exchangeCodeForSession.mockReset().mockResolvedValue({ error: null });
  auth.verifyOtp.mockReset().mockResolvedValue({ error: null });
});

describe("/auth/callback", () => {
  it("link de recuperação com token_hash só leva à página Continuar, sem consumir nada", async () => {
    const response = await call("?token_hash=abc&type=recovery&next=/today");
    expect(auth.verifyOtp).not.toHaveBeenCalled();
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
    const url = location(response);
    expect(`${url.pathname}${url.search}`).toBe("/confirm?token_hash=abc&type=recovery");
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("HEAD não troca código nem consome link", () => {
    const response = HEAD();
    expect(response.status).toBe(200);
    expect(auth.verifyOtp).not.toHaveBeenCalled();
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it.each(["signup", "magiclink", "email_change", "invite", ""])(
    "token_hash do tipo %j não é aceito",
    async (type) => {
      const url = location(await call(`?token_hash=abc&type=${type}`));
      expect(url.pathname).toBe("/login");
      expect(auth.verifyOtp).not.toHaveBeenCalled();
    },
  );

  it("o `code` do PKCE continua funcionando", async () => {
    const response = await call("?code=xyz&next=/calendar");
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith("xyz");
    expect(location(response).pathname).toBe("/calendar");
  });
});

describe("/auth/callback: volta do Google", () => {
  const google = "otto-social=google";
  const path = (response: Response) => `${location(response).pathname}${location(response).search}`;

  it.each([
    ["cancelou", "error=access_denied", "/login?error=social_cancelled&provider=google"],
    [
      "beta fechado, que também chega como access_denied",
      "error=access_denied&error_description=signup_not_allowed",
      "/login?error=beta_closed",
    ],
    [
      "a trava recusou",
      "error=server_error&error_code=unexpected_failure&error_description=Error+creating+identity",
      "/login?error=social_refused&provider=google",
    ],
    [
      "o serviço falhou",
      "error=server_error&error_code=unexpected_failure&error_description=boom",
      "/login?error=social_failed&provider=google",
    ],
  ])("%s", async (_name, query, expected) => {
    const response = await call(`?${query}`, google);
    expect(path(response)).toBe(expected);
    expect(response.headers.get("set-cookie")).toContain("otto-social=;");
  });

  it("guarda o destino para tentar de novo e não repassa o que o Auth mandou", async () => {
    const response = await call(
      "?error=access_denied&error_description=ana%40example.test",
      `${google}; otto-auth-next=%2Fcalendar`,
    );
    expect(path(response)).toBe("/login?error=social_cancelled&provider=google&next=%2Fcalendar");
    expect(path(response)).not.toContain("example");
  });

  it("mais de 5 minutos no provedor, sem ser pelo aplicativo, volta a Entrar", async () => {
    const response = await call("?error=invalid_request&error_code=bad_oauth_state", google);
    expect(path(response)).toBe("/login?error=social_failed&provider=google");
  });

  it("código que não troca vira falha do provedor", async () => {
    auth.exchangeCodeForSession.mockResolvedValueOnce({ error: { code: "bad_code_verifier" } });
    expect(path(await call("?code=xyz", google))).toBe(
      "/login?error=social_failed&provider=google",
    );
  });

  it("com sucesso vai ao destino do cookie e limpa os cookies", async () => {
    const response = await call("?code=xyz", `${google}; otto-auth-next=%2Fcalendar`);
    expect(path(response)).toBe("/calendar");
    const cookies = response.headers.get("set-cookie");
    expect(cookies).toContain("otto-social=;");
    expect(cookies).toContain("otto-auth-next=;");
  });

  it("volta ao pedido do aplicativo; vencido, explica", async () => {
    const pending = `/desktop/authorize?state=${"s".repeat(43)}&code_challenge=${"c".repeat(43)}`;
    const active = `${google}; otto-desktop-next=${encodeURIComponent(pending)}; otto-desktop-seen=1`;
    expect(path(await call("?code=xyz", active))).toBe(pending);
    expect(path(await call("?code=xyz", `${google}; otto-desktop-seen=1`))).toBe(
      "/desktop/expired",
    );
    expect(path(await call("?code=xyz", google))).toBe("/today");
  });
});

describe("/auth/callback com pedido do aplicativo", () => {
  const pending = `/desktop/authorize?state=${"s".repeat(43)}&code_challenge=${"c".repeat(43)}`;
  const inTime = `otto-desktop-next=${encodeURIComponent(pending)}; otto-desktop-seen=1`;
  const late = "otto-desktop-seen=1";
  const from = async (query: string, cookie: string) => {
    const response = await GET(
      new NextRequest(`http://localhost:3103/auth/callback${query}`, { headers: { cookie } }),
    );
    const url = location(response);
    return { path: `${url.pathname}${url.search}`, cookies: response.headers.get("set-cookie") };
  };
  const authError = "?error=invalid_request&error_code=bad_oauth_state";

  it("no prazo, a volta segue para a autorização do aplicativo", async () => {
    expect((await from("?code=xyz", inTime)).path).toBe(pending);
  });

  it.each([
    ["volta sem destino", "?code=xyz"],
    ["destino do aplicativo só no endereço", `?code=xyz&next=${encodeURIComponent(pending)}`],
    ["o provedor demorou demais", authError],
  ])("vencido mostra o aviso uma vez: %s", async (_name, query) => {
    const result = await from(query, late);
    expect(result.path).toBe("/desktop/expired");
    expect(result.cookies).toContain("otto-desktop-seen=;");
  });

  it("erro com o pedido no prazo volta ao login e guarda o pedido", async () => {
    const result = await from(authError, inTime);
    expect(result.path).toBe("/login?error=link_expired");
    expect(result.cookies).toBeNull();
  });

  it("recuperar a senha não vira aviso do aplicativo", async () => {
    const result = await from("?code=xyz", `${late}; otto-auth-next=/reset-password`);
    expect(result.path).toBe("/reset-password");
  });

  it("sem nada do aplicativo, abre o Otto como antes", async () => {
    expect((await from("?code=xyz", "")).path).toBe("/today");
  });
});
