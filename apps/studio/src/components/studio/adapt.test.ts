import { describe, expect, it } from "vitest";
import {
  captionTooLong,
  createVersions,
  siblingPlatforms,
  versionRows,
} from "@/components/studio/adapt";
import { type CardFields, type ContentCard, type NewCard, type Platform } from "@/lib/cards/model";

const draft: CardFields = {
  title: "Exemplo: 3 erros",
  platform: "tiktok",
  status: "editing",
  scheduled_date: "2026-12-29",
  record_date: "2026-12-27",
  scheduled_time: "18:00",
  hook: "gancho",
  script: "roteiro",
  caption: "legenda",
  notes: "só minha",
  template_ref: null,
  result_url: null,
  result_views: null,
  result_likes: null,
  result_comments: null,
  result_saves: null,
  result_followers: null,
};
const card = { id: "a", version_of: null, title: "título salvo" };
const pick = { date: "2026-12-29", time: "18:00" };

describe("versionRows", () => {
  it("copia o modelo de origem, nunca a série nem o resultado", () => {
    const [row] = versionRows(
      card,
      { ...draft, template_ref: "ready:list", result_views: 10, result_url: "https://e.test/p" },
      { x: pick },
      [],
    );
    expect(row).toMatchObject({ template_ref: "ready:list" });
    expect(Object.keys(row!).filter((k) => /^(result_|series_)/.test(k))).toEqual([]);
  });

  it("copia só título, gancho, roteiro, legenda e modelo, com o grupo do original", () => {
    expect(versionRows(card, draft, { instagram: pick }, [])).toEqual([
      {
        title: "Exemplo: 3 erros",
        platform: "instagram",
        status: "script",
        hook: "gancho",
        script: "roteiro",
        caption: "legenda",
        template_ref: null,
        scheduled_date: "2026-12-29",
        scheduled_time: "18:00",
        version_of: "a",
      },
    ]);
  });

  it("cópia de cópia continua no grupo do primeiro", () => {
    const [row] = versionRows({ ...card, id: "b", version_of: "a" }, draft, { x: pick }, []);
    expect(row!.version_of).toBe("a");
  });

  it("segue a ordem das redes e pula a própria e as que já têm cartão", () => {
    const rows = versionRows(
      card,
      draft,
      { linkedin: pick, instagram: pick, youtube: pick, tiktok: pick },
      [{ platform: "youtube" }],
    );
    expect(rows.map((r) => r.platform)).toEqual(["instagram", "linkedin"]);
  });

  it("sem dia não manda hora; sem roteiro fica em Ideia; título vazio usa o salvo", () => {
    const [row] = versionRows(
      card,
      { ...draft, script: "  ", title: " " },
      { x: { date: null, time: "18:00" } },
      [],
    );
    expect(row).toMatchObject({
      status: "idea",
      scheduled_date: null,
      scheduled_time: null,
      title: "título salvo",
    });
  });

  it("nada marcado, nada criado", () => {
    expect(versionRows(card, draft, {}, [])).toEqual([]);
  });
});

describe("captionTooLong", () => {
  it("compara com o recomendado de cada rede", () => {
    expect(captionTooLong("a".repeat(280), "x")).toBe(false);
    expect(captionTooLong("a".repeat(281), "x")).toBe(true);
    expect(captionTooLong("a".repeat(281), "instagram")).toBe(false);
  });
});

describe("siblingPlatforms", () => {
  const cards = [
    { id: "a", version_of: null, platform: "tiktok" as const },
    { id: "b", version_of: "a", platform: "youtube" as const },
    { id: "c", version_of: "a", platform: "instagram" as const },
    { id: "d", version_of: "a", platform: "instagram" as const },
    { id: "e", version_of: null, platform: "x" as const },
  ];

  it("traz as redes dos irmãos, sem repetir, na ordem fixa", () => {
    expect(siblingPlatforms(cards[0]!, cards)).toEqual(["youtube", "instagram"]);
    expect(siblingPlatforms(cards[1]!, cards)).toEqual(["tiktok", "instagram"]);
  });

  it("cartão sozinho não tem irmãos", () => {
    expect(siblingPlatforms(cards[4]!, cards)).toEqual([]);
  });
});

/** Banco de mentira cuja internet cai na hora de responder a uma gravação: o que foi mandado fica gravado. */
function fakeServer() {
  // só o que a regra de versões lê
  const row = (id: string, version_of: string | null, platform: Platform) =>
    ({ id, version_of, platform, created_at: id }) as ContentCard;
  const rows = [row("a", null, "tiktok")];
  const net = { online: true, dropOnWrite: false, writes: 0 };
  const attempt = (picked: Platform[]) =>
    createVersions<ContentCard, ContentCard>({
      flush: async () => true,
      read: async () => (net.online ? [...rows] : null),
      missing: (group) =>
        versionRows(card, draft, Object.fromEntries(picked.map((p) => [p, pick])), group),
      sync: async () => {},
      createMany: async (news: NewCard[]) => {
        net.writes += 1;
        const made = news.map((n, k) =>
          row(`n${rows.length + k}`, n.version_of ?? null, n.platform!),
        );
        rows.push(...made);
        if (net.dropOnWrite) net.online = false;
        return net.online ? made : null;
      },
    });
  return { net, attempt, platforms: () => rows.map((r) => r.platform).sort() };
}

describe("createVersions", () => {
  it("gravou, a resposta se perdeu e a releitura falhou: tentar de novo não duplica", async () => {
    const server = fakeServer();
    server.net.dropOnWrite = true;
    expect(await server.attempt(["instagram", "youtube"])).toBeNull();

    // ainda sem internet: não dá para ler, então não cria
    expect(await server.attempt(["instagram", "youtube"])).toBeNull();
    expect(server.net.writes).toBe(1);

    server.net.online = true;
    server.net.dropOnWrite = false;
    expect(await server.attempt(["instagram", "youtube"])).toEqual([]);
    expect(server.net.writes).toBe(1);
    expect(server.platforms()).toEqual(["instagram", "tiktok", "youtube"]);
  });

  it("não falta rede: atualiza a tela e não cria", async () => {
    let syncs = 0;
    const result = await createVersions({
      flush: async () => true,
      read: async () => [],
      missing: () => [],
      createMany: async () => {
        throw new Error("não devia criar");
      },
      sync: async () => {
        syncs += 1;
      },
    });
    expect(result).toEqual([]);
    expect(syncs).toBe(1);
  });

  it("cria só as redes que ainda não têm cartão", async () => {
    const server = fakeServer();
    await server.attempt(["instagram"]);
    const created = await server.attempt(["instagram", "youtube"]);
    expect(created!.map((c) => c.platform)).toEqual(["youtube"]);
    expect(server.platforms()).toEqual(["instagram", "tiktok", "youtube"]);
  });

  it("não cria nada se o que está pendente no original não salvou", async () => {
    let reads = 0;
    const result = await createVersions({
      flush: async () => false,
      read: async () => {
        reads += 1;
        return [];
      },
      missing: () => [],
      createMany: async () => [],
      sync: async () => {},
    });
    expect(result).toBeNull();
    expect(reads).toBe(0);
  });
});
