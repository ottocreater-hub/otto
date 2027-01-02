import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = { getUser: vi.fn(), updateUser: vi.fn() };
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth }) }));

import { markWhatsNewSeen } from "./actions";

const account = (seen?: string) => ({
  data: { user: { user_metadata: seen ? { whats_new_seen: seen } : {} } },
});

beforeEach(() => {
  vi.clearAllMocks();
  auth.getUser.mockResolvedValue(account());
  auth.updateUser.mockResolvedValue({ error: null });
});

describe("markWhatsNewSeen", () => {
  it("grava na conta", async () => {
    expect(await markWhatsNewSeen("2027-01-01")).toEqual({ ok: true });
    expect(auth.updateUser).toHaveBeenCalledWith({ data: { whats_new_seen: "2027-01-01" } });
  });

  it.each(["x", 1, null, undefined, {}])("recusa %s sem tocar na conta", async (id) => {
    expect(await markWhatsNewSeen(id)).toEqual({ ok: false });
    expect(auth.getUser).not.toHaveBeenCalled();
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("sem sessão não grava", async () => {
    auth.getUser.mockResolvedValue({ data: { user: null } });
    expect(await markWhatsNewSeen("2027-01-01")).toEqual({ ok: false });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("aba atrasada não volta atrás", async () => {
    auth.getUser.mockResolvedValue(account("2027-01-01"));
    expect(await markWhatsNewSeen("2026-12-28")).toEqual({ ok: true });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("falha ao gravar é dita", async () => {
    auth.updateUser.mockResolvedValue({ error: { message: "x" } });
    expect(await markWhatsNewSeen("2027-01-01")).toEqual({ ok: false });
  });
});
