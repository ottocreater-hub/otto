import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = { getUser: vi.fn() };
const rpc = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth, rpc }) }));

import { dismissAccessReset } from "./access-actions";

beforeEach(() => {
  vi.clearAllMocks();
  auth.getUser.mockResolvedValue({ data: { user: { id: "conta-a" } } });
});

describe("dismissAccessReset", () => {
  it("apaga o aviso da conta que o viu", async () => {
    await dismissAccessReset("conta-a");
    expect(rpc).toHaveBeenCalledWith("dismiss_access_reset");
  });

  it("não apaga o de outra conta, nem sem usuário", async () => {
    await dismissAccessReset("conta-b");
    auth.getUser.mockResolvedValue({ data: { user: null } });
    await dismissAccessReset("conta-a");
    expect(rpc).not.toHaveBeenCalled();
  });
});
