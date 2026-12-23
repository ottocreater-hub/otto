import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isEmailDeliveryOn } from "./email-delivery";

vi.mock("@/lib/env", () => ({
  getSupabaseConfig: () => ({ url: "https://auth.example", publishableKey: "chave-publica" }),
}));

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe("isEmailDeliveryOn", () => {
  it("lê a configuração pública do Auth com a chave publicável", async () => {
    fetchMock.mockResolvedValue(Response.json({ mailer_autoconfirm: false }));
    expect(await isEmailDeliveryOn()).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://auth.example/auth/v1/settings",
      expect.objectContaining({ headers: { apikey: "chave-publica" }, cache: "no-store" }),
    );
  });

  it("confirmação desligada: não há e-mail", async () => {
    fetchMock.mockResolvedValue(Response.json({ mailer_autoconfirm: true }));
    expect(await isEmailDeliveryOn()).toBe(false);
  });

  it.each([
    ["erro HTTP", () => Promise.resolve(new Response("", { status: 500 }))],
    ["falha de rede", () => Promise.reject(new Error("rede"))],
    ["corpo que não é JSON", () => Promise.resolve(new Response("<html>"))],
  ])("na dúvida (%s) mantém o comportamento com e-mail ligado", async (_name, reply) => {
    fetchMock.mockImplementation(reply);
    expect(await isEmailDeliveryOn()).toBe(true);
  });
});
