import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = { getUser: vi.fn(), updateUser: vi.fn() };
const db = { count: 0 as number | null, inserted: [] as unknown[][], insertError: null as unknown };
const from = vi.fn(() => ({
  select: async () => ({ count: db.count, error: db.count === null ? { code: "x" } : null }),
  insert: async (rows: unknown[]) => {
    if (!db.insertError) {
      db.inserted.push(rows);
      db.count = (db.count ?? 0) + rows.length;
    }
    return { error: db.insertError };
  },
}));

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth, from }) }));
vi.mock("@/lib/auth/locale", () => ({ requestLocale: async () => "pt-BR" }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));

import { dismissChecklist, finishOnboarding } from "./actions";

function form(start: string, platforms: string[] = []): FormData {
  const data = new FormData();
  data.set("account", "conta-a");
  data.set("start", start);
  data.set("today", new Date().toISOString().slice(0, 10));
  for (const p of platforms) data.append("platform", p);
  return data;
}
const run = (data: FormData) => finishOnboarding({ error: false }, data);

beforeEach(() => {
  vi.clearAllMocks();
  db.count = 0;
  db.inserted = [];
  db.insertError = null;
  auth.getUser.mockResolvedValue({ data: { user: { id: "conta-a", user_metadata: {} } } });
  auth.updateUser.mockResolvedValue({ error: null });
});

describe("finishOnboarding", () => {
  it("cria os 3 exemplos uma vez só, mesmo com envio repetido", async () => {
    await expect(run(form("examples", ["x", "tiktok"]))).rejects.toThrow("REDIRECT:/board");
    await expect(run(form("examples", ["x", "tiktok"]))).rejects.toThrow("REDIRECT:/board");
    expect(db.inserted).toHaveLength(1);
    expect(db.inserted[0]).toHaveLength(3);
    expect(auth.updateUser).toHaveBeenCalledWith({
      data: { onboarded_at: expect.any(String), platforms: ["x", "tiktok"] },
    });
  });

  it.each([
    ["connect", "REDIRECT:/connect"],
    ["blank", "REDIRECT:/board?card=new"],
    ["skip", "REDIRECT:/today"],
  ])("%s grava a preferência, não cria cartão e leva ao destino", async (start, target) => {
    await expect(run(form(start))).rejects.toThrow(target);
    expect(db.inserted).toHaveLength(0);
    expect(auth.updateUser).toHaveBeenCalledOnce();
  });

  it("Pular sem conseguir gravar vai para o quadro, para não voltar em laço", async () => {
    auth.updateUser.mockResolvedValueOnce({ error: { status: 500 } });
    await expect(run(form("skip"))).rejects.toThrow("REDIRECT:/board");
  });

  it("falha ao criar os exemplos mostra erro e não marca como concluído", async () => {
    db.insertError = { code: "x" };
    await expect(run(form("examples"))).resolves.toEqual({ error: true });
    db.insertError = null;
    db.count = null;
    await expect(run(form("examples"))).resolves.toEqual({ error: true });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("recusa escolha ou rede desconhecida", async () => {
    await expect(run(form("admin"))).resolves.toEqual({ error: true });
    await expect(run(form("examples", ["myspace"]))).resolves.toEqual({ error: true });
    expect(auth.getUser).not.toHaveBeenCalled();
  });

  it("sem usuário limpa a sessão e não grava nada", async () => {
    auth.getUser.mockResolvedValue({ data: { user: null } });
    await expect(run(form("examples"))).rejects.toThrow("REDIRECT:/auth/session-expired");
    await expect(dismissChecklist("conta-a")).resolves.toEqual({ ok: false });
    expect(db.inserted).toHaveLength(0);
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("dispensar grava só a data de dispensa", async () => {
    await expect(dismissChecklist("conta-a")).resolves.toEqual({ ok: true });
    expect(auth.updateUser).toHaveBeenCalledWith({
      data: { checklist_dismissed_at: expect.any(String) },
    });
  });

  it.each(["examples", "connect", "blank", "skip"])(
    "%s de uma tela aberta por outra conta não grava nada",
    async (start) => {
      auth.getUser.mockResolvedValue({ data: { user: { id: "conta-b", user_metadata: {} } } });
      await expect(run(form(start, ["x"]))).resolves.toEqual({ error: false, otherAccount: true });
      const semConta = form(start);
      semConta.delete("account");
      await expect(run(semConta)).resolves.toEqual({ error: false, otherAccount: true });
      expect(from).not.toHaveBeenCalled();
      expect(auth.updateUser).not.toHaveBeenCalled();
    },
  );

  it("outra conta não tem a lista dispensada", async () => {
    await expect(dismissChecklist("conta-b")).resolves.toEqual({ ok: false });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });
});
