import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CardFields } from "./model";
import { createSaveQueue, RETRY_MS, SESSION_TIMEOUT_MS } from "./save-queue";

type Row = CardFields & { id: string };
/** O que o servidor faz com a próxima gravação: grava, erro 500, sem rede, ou grava e perde a resposta. */
type Fate = "ok" | "500" | "drop" | "lost";

const card = (id: string): Row => ({
  id,
  title: "t0",
  platform: "tiktok",
  status: "idea",
  scheduled_date: null,
  record_date: null,
  scheduled_time: null,
  hook: "h0",
  script: "r0",
  caption: "",
  notes: "",
  template_ref: null,
  result_url: null,
  result_views: null,
  result_likes: null,
  result_comments: null,
  result_saves: null,
  result_followers: null,
});

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms);

function fakeServer(delay = 100) {
  const server = {
    delay,
    user: "ana" as string | null,
    sessionHangs: false,
    online: true,
    fates: [] as Fate[],
    db: new Map([
      ["a", card("a")],
      ["b", card("b")],
    ]),
    writes: [] as { id: string; patch: Partial<CardFields>; user: string | null }[],
    flying: 0,
    mostFlying: 0,
  };
  const queue = createSaveQueue<Row>({
    user: () =>
      server.sessionHangs ? new Promise<string | null>(() => {}) : Promise.resolve(server.user),
    async read(id) {
      if (!server.online) throw new Error("sem rede");
      const row = server.db.get(id);
      return row ? { ...row } : null;
    },
    async write(id, patch) {
      server.writes.push({ id, patch: { ...patch }, user: server.user });
      server.mostFlying = Math.max(server.mostFlying, ++server.flying);
      const fate = server.fates.shift() ?? (server.online ? "ok" : "drop");
      await wait(server.delay);
      server.flying -= 1;
      const row = server.db.get(id);
      if (fate === "500" || fate === "drop" || !row) throw new Error(fate);
      const next = { ...row, ...patch };
      server.db.set(id, next);
      if (fate === "lost") throw new Error("resposta perdida");
      return { ...next };
    },
  });
  queue.observe([card("a"), card("b")]);
  const unsaved = (id = "a") => queue.snapshot().get(id)?.unsaved ?? {};
  const theirs = (id = "a") => queue.snapshot().get(id)?.theirs ?? {};
  const status = (id = "a") => queue.snapshot().get(id)?.status ?? null;
  return { server, queue, unsaved, theirs, status };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const text = (patch: Partial<CardFields>, id = "a") => [id, patch, { retry: true }] as const;

describe.each([500, 3000, 6000])("gravação que falha depois de %i ms", (delay) => {
  it.each(["500", "drop"] as const)(
    "duas seguidas no mesmo campo (%s): nada se perde",
    async (fate) => {
      const { server, queue, unsaved, theirs, status } = fakeServer(delay);
      server.fates = [fate, fate];
      const first = queue.push(...text({ script: "r0 um" }));
      await tick(1500);
      const second = queue.push(...text({ script: "r0 um dois" }));
      expect(unsaved().script).toBe("r0 um dois");
      await tick(2 * delay + 200);
      expect(await first).toBe(false);
      expect(await second).toBe(false);
      expect(unsaved().script).toBe("r0 um dois");
      expect(status()).toBe("error");
      await tick(RETRY_MS + delay + 200);
      expect(server.db.get("a")?.script).toBe("r0 um dois");
      expect(unsaved()).toEqual({});
      expect(theirs()).toEqual({});
      expect(status()).toBe("saved");
      expect(server.mostFlying).toBe(1);
    },
  );

  it.each(["500", "drop"] as const)(
    "campos diferentes (%s): os dois salvam, sem aviso",
    async (fate) => {
      const { server, queue, unsaved, theirs } = fakeServer(delay);
      server.fates = [fate, fate];
      void queue.push(...text({ hook: "gancho novo" }));
      await tick(1500);
      void queue.push(...text({ script: "roteiro novo" }));
      await tick(2 * delay + 200);
      expect(unsaved()).toEqual({ hook: "gancho novo", script: "roteiro novo" });
      await tick(RETRY_MS + delay + 200);
      expect(server.db.get("a")).toMatchObject({ hook: "gancho novo", script: "roteiro novo" });
      expect(theirs()).toEqual({});
      expect(server.mostFlying).toBe(1);
    },
  );
});

describe("fila de gravação", () => {
  it("continua tentando enquanto falha e salva quando a rede volta", async () => {
    const { server, queue, unsaved } = fakeServer();
    server.online = false;
    void queue.push(...text({ notes: "n" }));
    await tick(3 * RETRY_MS);
    expect(unsaved()).toEqual({ notes: "n" });
    expect(queue.hasUnsaved()).toBe(true);
    server.online = true;
    queue.retryAll();
    await tick(200);
    expect(server.db.get("a")?.notes).toBe("n");
    expect(queue.hasUnsaved()).toBe(false);
  });

  it("a primeira falha e a segunda passa: vale o mais novo", async () => {
    const { server, queue } = fakeServer(3000);
    server.fates = ["500"];
    void queue.push(...text({ script: "um" }));
    await tick(1500);
    const second = queue.push(...text({ script: "um dois" }));
    await tick(6500);
    expect(await second).toBe(true);
    expect(server.db.get("a")?.script).toBe("um dois");
  });

  it("um cartão não segura o outro", async () => {
    const { server, queue, unsaved } = fakeServer();
    server.fates = ["500"];
    void queue.push(...text({ hook: "x" }, "a"));
    void queue.push(...text({ hook: "y" }, "b"));
    await tick(200);
    expect(server.db.get("b")?.hook).toBe("y");
    expect(unsaved("a")).toEqual({ hook: "x" });
  });

  it("flush tenta já e diz se sobrou algo", async () => {
    const { server, queue } = fakeServer();
    server.fates = ["500"];
    void queue.push(...text({ hook: "x" }));
    await tick(200);
    const now = queue.flush("a");
    await tick(200);
    expect(await now).toBe(true);
    expect(await queue.flush("a")).toBe(true);
  });

  it("flush durante uma gravação espera o fim dela", async () => {
    const { server, queue } = fakeServer(1000);
    server.fates = ["500"];
    void queue.push(...text({ hook: "x" }));
    await tick(10);
    let result: boolean | undefined;
    void queue.flush("a").then((ok) => (result = ok));
    await tick(500);
    expect(result).toBeUndefined();
    await tick(600);
    expect(result).toBe(false);
  });

  it("avisa que salvou mesmo quando só a segunda tentativa passa", async () => {
    const { server, queue } = fakeServer();
    server.fates = ["500"];
    const saved = vi.fn();
    void queue.push("a", { status: "published" }, { retry: true, onSaved: saved });
    await tick(200);
    expect(saved).not.toHaveBeenCalled();
    await tick(RETRY_MS + 200);
    expect(saved).toHaveBeenCalledTimes(1);
  });
});

describe("mover e apagar com gravação na fila", () => {
  it("mover grava junto e não é desfeito pelo que estava na fila", async () => {
    const { server, queue } = fakeServer();
    server.fates = ["500"];
    void queue.push(...text({ status: "script", script: "novo" }));
    await tick(200);
    const moved = queue.push("a", { status: "recording" }, { retry: false });
    await tick(200);
    expect(await moved).toBe(true);
    await tick(RETRY_MS * 2);
    expect(server.db.get("a")).toMatchObject({ status: "recording", script: "novo" });
  });

  it("mover que falha é descartado; o texto continua na fila", async () => {
    const { server, queue, unsaved } = fakeServer();
    server.fates = ["500", "500"];
    void queue.push(...text({ script: "novo" }));
    await tick(200);
    const moved = queue.push("a", { status: "recording" }, { retry: false });
    await tick(200);
    expect(await moved).toBe(false);
    expect(unsaved()).toEqual({ script: "novo" });
    await tick(RETRY_MS + 200);
    expect(server.db.get("a")).toMatchObject({ status: "idea", script: "novo" });
  });

  it("apagado aqui: a fila para e não recebe mais nada", async () => {
    const { server, queue, unsaved } = fakeServer();
    server.fates = ["500"];
    void queue.push(...text({ hook: "x" }));
    await tick(200);
    queue.hold("a");
    await tick(RETRY_MS * 2);
    server.db.delete("a");
    queue.drop("a");
    expect(await queue.push(...text({ hook: "tarde" }))).toBe(false);
    await tick(RETRY_MS * 2);
    expect(server.writes).toHaveLength(1);
    expect(unsaved()).toEqual({});
    expect(queue.hasUnsaved()).toBe(false);
  });

  it("não conseguiu apagar: o texto segue na fila", async () => {
    const { server, queue } = fakeServer();
    server.fates = ["500"];
    void queue.push(...text({ hook: "x" }));
    await tick(200);
    queue.hold("a");
    queue.release("a");
    await tick(200);
    expect(server.db.get("a")?.hook).toBe("x");
  });

  it("apagado em outro lugar durante a falha: desiste e avisa a tela", async () => {
    const { server, queue } = fakeServer();
    const events: string[] = [];
    queue.subscribe((e) => events.push(e.type));
    server.fates = ["500"];
    void queue.push(...text({ hook: "x" }));
    await tick(200);
    server.db.delete("a");
    await tick(RETRY_MS + 200);
    expect(events).toContain("gone");
    expect(server.writes).toHaveLength(1);
    expect(queue.hasUnsaved()).toBe(false);
  });
});

describe("mudança de outro lugar no mesmo campo, durante a falha", () => {
  async function conflict() {
    const fake = fakeServer();
    fake.server.fates = ["500"];
    void fake.queue.push(...text({ script: "meu" }));
    await tick(200);
    fake.server.db.set("a", { ...card("a"), script: "do Claude" });
    await tick(RETRY_MS + 200);
    return fake;
  }

  it("não grava por cima: para o campo e mostra a versão de fora", async () => {
    const { server, queue, theirs, unsaved, status } = await conflict();
    await tick(RETRY_MS * 4);
    queue.retryAll();
    await tick(200);
    expect(server.db.get("a")?.script).toBe("do Claude");
    expect(server.writes).toHaveLength(1);
    expect(theirs()).toEqual({ script: "do Claude" });
    expect(unsaved()).toEqual({ script: "meu" });
    expect(status()).toBe("error");
    expect(queue.hasUnsaved()).toBe(true);
    expect(await queue.flush("a")).toBe(false);
  });

  it("continuar digitando não vale como escolha", async () => {
    const { server, queue, unsaved } = await conflict();
    expect(await queue.push(...text({ script: "meu e mais" }))).toBe(false);
    await tick(RETRY_MS * 2);
    expect(server.db.get("a")?.script).toBe("do Claude");
    expect(unsaved()).toEqual({ script: "meu e mais" });
  });

  it("os outros campos continuam salvando", async () => {
    const { server, queue } = await conflict();
    const other = queue.push(...text({ notes: "n" }));
    await tick(200);
    expect(await other).toBe(true);
    expect(server.db.get("a")).toMatchObject({ script: "do Claude", notes: "n" });
  });

  it("manter o meu: grava", async () => {
    const { server, queue, theirs, unsaved } = await conflict();
    queue.keepMine("a");
    await tick(200);
    expect(server.db.get("a")?.script).toBe("meu");
    expect(theirs()).toEqual({});
    expect(unsaved()).toEqual({});
  });

  it("ver versão nova: fica a de fora e nada é gravado", async () => {
    const { server, queue, theirs, unsaved, status } = await conflict();
    expect(queue.takeTheirs("a")).toEqual({ script: "do Claude" });
    await tick(RETRY_MS * 2);
    expect(server.db.get("a")?.script).toBe("do Claude");
    expect(server.writes).toHaveLength(1);
    expect(theirs()).toEqual({});
    expect(unsaved()).toEqual({});
    expect(status()).not.toBe("error");
    expect(queue.hasUnsaved()).toBe(false);
  });

  it("mudou de novo enquanto esperava: mostra a mais nova", async () => {
    const { server, theirs } = await conflict();
    server.db.set("a", { ...card("a"), script: "de outra aba" });
    await tick(RETRY_MS + 200);
    expect(theirs()).toEqual({ script: "de outra aba" });
  });

  it("apagado enquanto esperava a escolha: desiste", async () => {
    const { server, queue } = await conflict();
    server.db.delete("a");
    await tick(RETRY_MS + 200);
    expect(queue.hasUnsaved()).toBe(false);
  });

  it("vista pela releitura da tela também para o campo", async () => {
    const { server, queue, theirs } = fakeServer();
    server.fates = ["500"];
    void queue.push(...text({ script: "meu" }));
    await tick(200);
    server.db.set("a", { ...card("a"), script: "de outra aba" });
    queue.observe([{ ...card("a"), script: "de outra aba" }]);
    expect(theirs()).toEqual({ script: "de outra aba" });
    await tick(RETRY_MS * 3);
    expect(server.db.get("a")?.script).toBe("de outra aba");
  });
});

describe("o que não é conflito", () => {
  it("em outro campo: não mexe e não avisa", async () => {
    const { server, queue, theirs } = fakeServer();
    server.fates = ["500"];
    void queue.push(...text({ script: "meu" }));
    await tick(200);
    server.db.set("a", { ...card("a"), hook: "do Claude" });
    await tick(RETRY_MS + 200);
    expect(theirs()).toEqual({});
    expect(server.db.get("a")).toMatchObject({ script: "meu", hook: "do Claude" });
  });

  it("gravou mas a resposta se perdeu: não é mudança de outra pessoa", async () => {
    const { server, queue, theirs } = fakeServer(3000);
    server.fates = ["lost"];
    void queue.push(...text({ script: "um" }));
    await tick(1500);
    void queue.push(...text({ script: "um dois" }));
    await tick(8000);
    expect(server.db.get("a")?.script).toBe("um dois");
    expect(theirs()).toEqual({});
  });
});

describe("conta", () => {
  it("outra conta na sessão: joga a fila fora sem gravar", async () => {
    const { server, queue, unsaved } = fakeServer();
    queue.bind("ana");
    server.fates = ["500"];
    void queue.push(...text({ notes: "segredo da Ana" }));
    await tick(200);
    server.user = "bia";
    await tick(RETRY_MS * 2);
    expect(server.writes.every((w) => w.user === "ana")).toBe(true);
    expect(unsaved()).toEqual({});
    expect(queue.hasUnsaved()).toBe(false);
  });

  it("a tela montada com outra conta limpa antes de tentar", async () => {
    const { server, queue } = fakeServer();
    queue.bind("ana");
    server.fates = ["500"];
    void queue.push(...text({ notes: "x" }));
    await tick(200);
    queue.bind("bia");
    await tick(RETRY_MS * 2);
    expect(server.writes).toHaveLength(1);
  });

  it("sem sessão: guarda e não envia", async () => {
    const { server, queue, unsaved } = fakeServer();
    server.user = null;
    void queue.push(...text({ notes: "x" }));
    await tick(RETRY_MS * 2);
    expect(server.writes).toHaveLength(0);
    expect(unsaved()).toEqual({ notes: "x" });
  });

  it("saiu da conta: fila vazia, resposta atrasada ignorada, nada novo entra", async () => {
    const { server, queue } = fakeServer(3000);
    server.fates = ["500"];
    const flying = queue.push(...text({ notes: "x" }));
    await tick(1000);
    queue.close();
    expect(await flying).toBe(false);
    expect(await queue.push(...text({ notes: "y" }))).toBe(false);
    await tick(RETRY_MS * 3);
    expect(server.writes).toHaveLength(1);
    expect(queue.hasUnsaved()).toBe(false);
  });
});

describe("sessão que não responde", () => {
  it("depois de 30 s vira falha, e a fila volta a tentar", async () => {
    const { server, queue, status } = fakeServer();
    server.sessionHangs = true;
    const result = queue.push(...text({ hook: "h1" }));
    await tick(SESSION_TIMEOUT_MS);
    expect(await result).toBe(false);
    expect(status()).toBe("error");
    server.sessionHangs = false;
    await tick(RETRY_MS + 200);
    expect(server.db.get("a")?.hook).toBe("h1");
    expect(queue.hasUnsaved()).toBe(false);
  });
});

describe("antes de sair da conta", () => {
  it("tenta já todos os cartões e diz se sobrou texto", async () => {
    const { server, queue } = fakeServer();
    server.online = false;
    void queue.push(...text({ hook: "h1" }, "a"));
    void queue.push(...text({ hook: "h2" }, "b"));
    await tick(200);
    const failing = queue.flushAll();
    await tick(200);
    expect(await failing).toBe(false);
    server.online = true;
    const saving = queue.flushAll();
    await tick(200);
    expect(await saving).toBe(true);
    expect([server.db.get("a")?.hook, server.db.get("b")?.hook]).toEqual(["h1", "h2"]);
  });

  it("com versão para escolher, sobra texto", async () => {
    const { server, queue } = fakeServer();
    server.online = false;
    void queue.push(...text({ hook: "meu" }));
    await tick(200);
    queue.observe([{ ...card("a"), hook: "de fora" }]);
    expect(await queue.flushAll()).toBe(false);
  });
});

describe("aviso de cartão preso", () => {
  it("continua preso enquanto tenta de novo, e solta quando salva", async () => {
    const { server, queue, status } = fakeServer();
    const stuck = () => queue.snapshot().get("a")?.stuck;
    server.online = false;
    void queue.push(...text({ hook: "h1" }));
    expect(stuck()).toBe(false);
    await tick(200);
    expect(stuck()).toBe(true);
    server.online = true;
    queue.retryAll();
    await tick(10);
    expect([status(), stuck()]).toEqual(["saving", true]);
    await tick(200);
    expect(stuck()).toBe(false);
  });
});
