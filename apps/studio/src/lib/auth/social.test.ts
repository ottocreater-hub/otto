import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { asSocialProvider, enabledSocialProviders, loginErrorFor } from "./social";

vi.mock("@/lib/env", () => ({
  getSupabaseConfig: () => ({ url: "https://auth.example", publishableKey: "chave-publica" }),
}));

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe("enabledSocialProviders", () => {
  it("mostra só o Google, mesmo com outro provedor ligado no Auth", async () => {
    fetchMock.mockResolvedValue(Response.json({ external: { google: true, github: true } }));
    expect(await enabledSocialProviders()).toEqual(["google"]);
  });

  it.each([
    ["Google desligado", Response.json({ external: { google: false, github: true } })],
    ["resposta sem `external`", Response.json({})],
    ["valor que não é `true`", Response.json({ external: { google: "true" } })],
    ["erro do servidor", new Response("x", { status: 500 })],
    ["corpo que não é JSON", new Response("<html>")],
  ])("%s: nenhum botão", async (_name, response) => {
    fetchMock.mockResolvedValue(response);
    expect(await enabledSocialProviders()).toEqual([]);
  });

  it("Auth fora do ar: nenhum botão", async () => {
    fetchMock.mockRejectedValue(new Error("timeout"));
    expect(await enabledSocialProviders()).toEqual([]);
  });
});

describe("loginErrorFor", () => {
  const read = (query: string) => loginErrorFor(new URLSearchParams(query), "google");

  it("cancelar e beta fechado são os dois `access_denied`, e não se confundem", () => {
    expect(read("error=access_denied&error_description=The+user+denied")).toEqual({
      error: "social_cancelled",
      provider: "google",
    });
    expect(read("error=access_denied&error_code=&error_description=signup_not_allowed")).toEqual({
      error: "beta_closed",
    });
  });

  it("recusa da trava: uma mensagem só", () => {
    expect(
      read(
        "error=server_error&error_code=unexpected_failure&error_description=Error+creating+identity",
      ),
    ).toEqual({ error: "social_refused", provider: "google" });
  });

  it.each([
    "error=server_error&error_description=provider+said+no",
    "error=server_error&error_code=unexpected_failure&error_description=Unable+to+exchange+external+code",
    "error=server_error&error_code=unexpected_failure&error_description=Error+getting+user+profile+from+external+provider",
    "error=invalid_request&error_code=bad_oauth_state&error_description=OAuth+state+has+expired",
    "error=access_denied&error_code=user_banned",
  ])("outro erro é falha do serviço: %s", (query) => {
    expect(read(query)).toEqual({ error: "social_failed", provider: "google" });
  });

  it("link de e-mail vencido continua sendo link vencido, mesmo depois de um clique no provedor", () => {
    expect(read("error=access_denied&error_code=otp_expired")).toEqual({ error: "link_expired" });
    expect(read("")).toEqual({ error: "link_expired" });
  });

  it("sem saber o provedor, não inventa um", () => {
    const unknown = loginErrorFor(new URLSearchParams("error=server_error"), null);
    expect(unknown).toEqual({ error: "link_expired" });
  });

  it("só aceita o Google", () => {
    expect(asSocialProvider("google")).toBe("google");
    expect(asSocialProvider("github")).toBeNull();
    expect(asSocialProvider(undefined)).toBeNull();
  });
});
