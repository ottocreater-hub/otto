/** A fila ligada ao banco, com o `fetch` dos cartões: sessão encerrada não é "cartão apagado". */
import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionWatch, watchedFetch } from "@/lib/auth/session-gone";

let ended = false;
const watch = createSessionWatch();
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const client = createClient("http://lab.test", "sb_publishable_test", {
  auth: { persistSession: false, autoRefreshToken: false },
  global: {
    fetch: watchedFetch(
      watch,
      "sb_publishable_test",
      () => {},
      async (_input, init) => {
        if (ended) return json(403, { code: "28000", message: "session ended" });
        // Cartão apagado em outro lugar: a gravação não acha a linha e a releitura vem vazia.
        return init?.method === "PATCH" ? json(406, { code: "PGRST116" }) : json(200, []);
      },
    ),
  },
});
const session = { access_token: "h.e30.s", user: { id: "u1" } };
vi.spyOn(client.auth, "getSession").mockResolvedValue({
  data: { session },
  error: null,
} as never);
vi.mock("./client", () => ({ getCardsClient: () => client }));

const { cardSaves } = await import("./card-saves");

describe("card-saves", () => {
  const gone: string[] = [];
  let off: () => void;

  beforeEach(() => {
    vi.useFakeTimers();
    gone.length = 0;
    cardSaves.bind("u1");
    off = cardSaves.subscribe((event) => {
      if (event.type === "gone") gone.push(event.id);
    });
  });
  afterEach(() => {
    off();
    cardSaves.clear();
    vi.useRealTimers();
  });

  it("sessão encerrada (403 28000): o texto fica na fila e o cartão não some", async () => {
    ended = true;
    expect(await cardSaves.push("c1", { title: "texto novo" }, { retry: true })).toBe(false);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(gone).toEqual([]);
    expect(cardSaves.snapshot().get("c1")?.unsaved).toEqual({ title: "texto novo" });
    expect(watch.gone()).toBe(true);
  });

  it("sessão viva e linha nula: o cartão foi apagado", async () => {
    ended = false;
    expect(await cardSaves.push("c2", { title: "x" }, { retry: true })).toBe(false);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(gone).toEqual(["c2"]);
    expect(cardSaves.hasUnsaved()).toBe(false);
  });
});
