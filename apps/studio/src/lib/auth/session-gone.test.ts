import { describe, expect, it, vi } from "vitest";
import { createSessionWatch, watchedFetch } from "./session-gone";

/** Um token com o `sub` que interessa; a assinatura não é lida. */
const token = (sub: string, n = 1) => `h.${btoa(JSON.stringify({ sub, n }))}.s`;
const KEY = "sb_publishable_test";
const TABLE = "http://lab.test/rest/v1/content_cards?select=id";
const RPC = "http://lab.test/rest/v1/rpc/account_access";
const STORAGE = "http://lab.test/storage/v1/object/list/card-images";
const AUTH = "http://lab.test/auth/v1/token";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
const GONE_TABLE = () => json(403, { code: "28000", message: "session ended" });
const GONE_STORAGE = () =>
  json(500, {
    statusCode: "500",
    error: "DatabaseError",
    message: "database error, code: 28000",
  });

function setup() {
  const watch = createSessionWatch();
  const anonymous = vi.fn();
  let next: () => Response | Promise<Response> = () => json(200, []);
  const fetcher = watchedFetch(watch, KEY, anonymous, async () => next());
  const call = (url: string, bearer = token("a"), answer?: () => Response | Promise<Response>) => {
    if (answer) next = answer;
    return fetcher(url, { headers: { Authorization: `Bearer ${bearer}` } });
  };
  return { watch, anonymous, call };
}

describe("o que marca a sessão como encerrada", () => {
  it.each([
    ["tabela", TABLE, GONE_TABLE],
    ["RPC", RPC, GONE_TABLE],
    ["Storage", STORAGE, GONE_STORAGE],
  ])("%s com 28000", async (_name, url, answer) => {
    const { watch, call } = setup();
    const response = await call(url, token("a"), answer);
    expect(watch.gone()).toBe(true);
    // a resposta segue inteira para quem chamou
    expect(await response.json()).toMatchObject({ message: expect.any(String) });
  });

  it("o cliente saiu sozinho (SIGNED_OUT ou sessão nula sem erro) depois de já ter havido uma", () => {
    const watch = createSessionWatch();
    watch.signedOut();
    expect(watch.gone()).toBe(false); // nunca houve sessão nesta aba
    watch.seen(token("a"));
    watch.signedOut();
    expect(watch.gone()).toBe(true);
  });

  it("pedido sem usuário é avisado a quem sabe perguntar pela sessão", async () => {
    const { anonymous, call } = setup();
    await call(TABLE, KEY, () => json(401, { code: "42501" }));
    expect(anonymous).toHaveBeenCalledOnce();
  });
});

describe("o que nunca marca", () => {
  it.each([
    ["401 42501", TABLE, () => json(401, { code: "42501" })],
    ["403 com outro código", TABLE, () => json(403, { code: "42501" })],
    ["403 sem corpo", TABLE, () => new Response(null, { status: 403 })],
    ["500 sem 28000", STORAGE, () => json(500, { message: "database error, code: 57014" })],
    ["503", TABLE, () => new Response("upstream", { status: 503 })],
    ["28000 fora de tabela e Storage", AUTH, GONE_TABLE],
  ])("%s", async (_name, url, answer) => {
    const { watch, call } = setup();
    await call(url, token("a"), answer);
    expect(watch.gone()).toBe(false);
  });

  it("falha de rede: o erro segue para quem chamou", async () => {
    const { watch, call } = setup();
    await expect(
      call(TABLE, token("a"), () => Promise.reject(new TypeError("Failed to fetch"))),
    ).rejects.toThrow("Failed to fetch");
    expect(watch.gone()).toBe(false);
  });

  it("saída pedida nesta aba", async () => {
    const { watch, call } = setup();
    watch.seen(token("a"));
    watch.leaving();
    watch.signedOut();
    await call(TABLE, token("a"), GONE_TABLE);
    expect(watch.gone()).toBe(false);
  });
});

describe("token velho e volta da sessão", () => {
  it("resposta atrasada de um token velho não marca a sessão nova", async () => {
    const { watch, call } = setup();
    let answer!: (response: Response) => void;
    const late = call(
      TABLE,
      token("a", 1),
      () => new Promise<Response>((resolve) => (answer = resolve)),
    );
    await Promise.resolve();
    const old = answer;
    await call(TABLE, token("a", 2), () => json(200, []));
    old(GONE_TABLE());
    await late;
    expect(watch.gone()).toBe(false);
  });

  it("só desmarca quando uma resposta boa vem com outro token", async () => {
    const { watch, call } = setup();
    await call(TABLE, token("a", 1), GONE_TABLE);
    await call(TABLE, token("a", 1), () => json(200, []));
    expect(watch.gone()).toBe(true);
    await call(TABLE, token("a", 2), () => json(200, []));
    expect(watch.gone()).toBe(false);
    expect(watch.otherAccount()).toBe(false);
  });

  it("outra conta não devolve a sessão: fica marcada e avisa", async () => {
    const { watch, call } = setup();
    await call(TABLE, token("a"), GONE_TABLE);
    const listener = vi.fn();
    watch.subscribe(listener);
    await call(TABLE, token("b"), () => json(200, []));
    expect(watch.gone()).toBe(true);
    expect(watch.otherAccount()).toBe(true);
    expect(listener).toHaveBeenCalled();
  });
});

describe.each([
  ["com a sessão encerrada", true],
  ["sem a aba ter percebido o fim da sessão", false],
])("outra conta não grava nada: %s", (_when, noticed) => {
  const ORIGIN = "http://lab.test";
  const UPLOAD = `${ORIGIN}/storage/v1/object/card-images/b/card/foto.jpg`;
  const SIGN = `${ORIGIN}/storage/v1/object/sign/card-images`;
  const PROBE = `GET ${ORIGIN}/rest/v1/rpc/account_access`;

  /** A aba é da conta "a". `alive`: a conta que chega depois está mesmo dentro? */
  async function tab({ alive = true } = {}) {
    const watch = createSessionWatch();
    const out: string[] = [];
    let first = true;
    const fetcher = watchedFetch(watch, KEY, vi.fn(), async (input, init) => {
      const url = String(input);
      out.push(`${init?.method ?? "GET"} ${url}`);
      if (first) return noticed ? GONE_TABLE() : json(200, []);
      if (!alive && url.includes("/rpc/account_access")) return GONE_TABLE();
      return json(200, []);
    });
    const call = (url: string, method = "GET", bearer = token("b")) =>
      fetcher(url, { method, headers: { Authorization: `Bearer ${bearer}` } });
    await call(TABLE, "GET", token("a"));
    first = false;
    out.length = 0;
    return { watch, out, call };
  }

  it.each([
    ["criar na tabela", "POST", TABLE],
    ["mudar na tabela", "PATCH", TABLE],
    ["apagar na tabela", "DELETE", TABLE],
    ["RPC", "POST", `${ORIGIN}/rest/v1/rpc/create_api_token`],
    ["envio ao Storage", "POST", UPLOAD],
    ["apagar no Storage", "DELETE", `${ORIGIN}/storage/v1/object/card-images`],
    ["mover no Storage", "POST", `${ORIGIN}/storage/v1/object/move`],
  ])("%s não chega ao envio, mesmo sendo o primeiro pedido", async (_name, method, url) => {
    const { watch, out, call } = await tab();
    const response = await call(url, method);
    // falha como o banco falharia para uma sessão encerrada
    expect(response.ok).toBe(false);
    expect(await response.json()).toMatchObject(
      url.includes("/storage/") ? { message: "database error, code: 28000" } : { code: "28000" },
    );
    // só a conferência (leitura) saiu, e ela já revela a troca
    expect(out).toEqual([PROBE]);
    expect(watch.otherAccount()).toBe(true);
  });

  it.each([
    ["tabela", "GET", TABLE],
    ["contagem", "HEAD", TABLE],
    ["lista do Storage", "POST", STORAGE],
    ["endereços assinados", "POST", SIGN],
  ])("leitura (%s) passa e marca a troca", async (_name, method, url) => {
    const { watch, out, call } = await tab();
    expect((await call(url, method)).status).toBe(200);
    expect(out).toEqual([`${method} ${url}`, PROBE]);
    expect(watch.otherAccount()).toBe(true);
  });

  it("account_access passa, mesmo indo por POST, e prova a troca sozinho", async () => {
    const { watch, out, call } = await tab();
    expect((await call(RPC, "POST")).status).toBe(200);
    expect(out).toEqual([`POST ${RPC}`]);
    expect(watch.otherAccount()).toBe(true);
  });

  it("token que não dá para ler não barra", async () => {
    const { watch, out, call } = await tab();
    await call(TABLE, "POST", "ilegivel");
    expect(out).toEqual([`POST ${TABLE}`]);
    expect(watch.otherAccount()).toBe(false);
  });

  it("outra conta também sem sessão: nada muda de dono, nem com a tabela vazia", async () => {
    const { watch, call } = await tab({ alive: false });
    await call(TABLE);
    await call(TABLE, "POST");
    expect(watch.otherAccount()).toBe(false);
    expect(watch.gone()).toBe(noticed);
  });

  it("depois de confirmada a troca, não confere de novo e segue sem gravar", async () => {
    const { out, call } = await tab();
    await call(TABLE);
    out.length = 0;
    await call(TABLE, "POST");
    expect(out).toEqual([]);
  });

  it("a outra conta sai de novo: o aviso continua sendo da conta da aba", async () => {
    const { watch, call } = await tab();
    await call(TABLE, "GET", token("b"));
    watch.signedOut();
    await call(TABLE, "GET", token("a", 2));
    expect(watch.gone()).toBe(false);
  });

  it("a mesma conta com token novo grava e a sessão volta", async () => {
    const { watch, out, call } = await tab();
    const response = await call(TABLE, "PATCH", token("a", 2));
    expect(response.status).toBe(200);
    expect(out).toEqual([`PATCH ${TABLE}`]);
    expect(watch.gone()).toBe(false);
  });
});

describe("o que está pendente", () => {
  it("cada formulário se registra; o texto junta os que têm algo", () => {
    const watch = createSessionWatch();
    let typed = "";
    const off = watch.register({ pending: () => typed !== "", text: () => typed });
    watch.register({ pending: () => false, text: () => "não entra" });
    watch.register({ pending: () => true }); // envio de imagem: pende, mas não é texto
    expect(watch.unsavedText()).toBe("");
    typed = "  roteiro  ";
    watch.register({ pending: () => true, text: () => "legenda" });
    expect(watch.unsavedText()).toBe("roteiro\n\nlegenda");
    off();
    expect(watch.unsavedText()).toBe("legenda");
    expect(watch.hasUnsaved()).toBe(true);
  });

  it("segura a pessoa só com a sessão encerrada e algo pendente", () => {
    const watch = createSessionWatch();
    watch.register({ pending: () => true });
    expect(watch.hold()).toBe(false);
    watch.seen(token("a"));
    watch.signedOut();
    expect(watch.hold()).toBe(true);
  });
});
