import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = { exchangeCodeForSession: vi.fn(), verifyOtp: vi.fn() };
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth }) }));

import { GET, HEAD } from "./route";

const call = (query: string) => GET(new NextRequest(`http://localhost:3103/auth/callback${query}`));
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
