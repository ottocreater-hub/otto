import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  browserSignInUrl,
  cancelLink,
  createSignIn,
  exchangeCode,
  findDeepLink,
  parseCallback,
  SIGN_IN_TTL_MS,
  signInAction,
  startLink,
} from "./sign-in";

const ORIGIN = "https://useotto.vercel.app";
const CODE = "c".repeat(43);
const callback = (state: string, code = CODE) => `otto://auth/callback?code=${code}&state=${state}`;

function setup() {
  let time = 1_000;
  const signIn = createSignIn(() => time);
  return { signIn, pass: (ms: number) => (time += ms) };
}

describe("volta do navegador", () => {
  it("aceita a resposta do próprio pedido e entrega o segredo que gera o resumo", () => {
    const { signIn } = setup();
    const { state, challenge } = signIn.begin();
    const grant = signIn.accept(callback(state));
    expect(grant?.code).toBe(CODE);
    expect(
      createHash("sha256")
        .update(grant?.verifier ?? "")
        .digest("base64url"),
    ).toBe(challenge);
    expect(grant?.verifier).toHaveLength(43);
  });

  it("descarta link que o aplicativo não pediu", () => {
    const { signIn } = setup();
    expect(signIn.accept(callback("qualquer"))).toBeNull();
  });

  it("descarta state errado sem perder o pedido em andamento", () => {
    const { signIn } = setup();
    const { state } = signIn.begin();
    expect(signIn.accept(callback("outro"))).toBeNull();
    expect(signIn.accept(callback(state))).not.toBeNull();
  });

  it("só vale uma vez", () => {
    const { signIn } = setup();
    const link = callback(signIn.begin().state);
    expect(signIn.accept(link)).not.toBeNull();
    expect(signIn.accept(link)).toBeNull();
    expect(signIn.isPending()).toBe(false);
  });

  it("vence em 10 minutos", () => {
    const { signIn, pass } = setup();
    const { state } = signIn.begin();
    pass(SIGN_IN_TTL_MS);
    expect(signIn.accept(callback(state))).toBeNull();
    expect(signIn.isPending()).toBe(false);
  });

  it("vale até o último instante antes de vencer", () => {
    const { signIn, pass } = setup();
    const { state } = signIn.begin();
    pass(SIGN_IN_TTL_MS - 1);
    expect(signIn.accept(callback(state))).not.toBeNull();
  });

  it("não aceita nada depois de cancelado", () => {
    const { signIn } = setup();
    const { state } = signIn.begin();
    signIn.cancel();
    expect(signIn.accept(callback(state))).toBeNull();
  });

  it("pedido novo substitui o anterior", () => {
    const { signIn } = setup();
    const first = signIn.begin();
    const second = signIn.begin();
    expect(second.state).not.toBe(first.state);
    expect(second.challenge).not.toBe(first.challenge);
    expect(signIn.accept(callback(first.state))).toBeNull();
    expect(signIn.accept(callback(second.state))).not.toBeNull();
  });

  it.each([
    "otto://auth/callback",
    `otto://auth/callback?code=${CODE}`,
    "otto://auth/callback?state=s",
    "otto://auth/callback?code=&state=s",
    `otto://auth/callback?code=${CODE}&state=`,
    `otto://auth/callback?code=${CODE}&state=s&next=https://example.test`,
    `otto://auth/callback?code=${CODE}&code=b&state=s`,
    `otto://auth/callback?code=${CODE}&state=s#fim`,
    `otto://auth/callback?code=${CODE.slice(1)}%20&state=s`,
    `otto://auth/callback/?code=${CODE}&state=s`,
    `otto://auth/outro?code=${CODE}&state=s`,
    `otto://outro/callback?code=${CODE}&state=s`,
    `otto://user@auth/callback?code=${CODE}&state=s`,
    `otto://auth:80/callback?code=${CODE}&state=s`,
    `OTTO://auth/callback?code=${CODE}&state=s`,
    `https://auth/callback?code=${CODE}&state=s`,
    `otto://auth/callback?code=${CODE.slice(1)}&state=s`,
    `otto://auth/callback?code=${CODE}x&state=s`,
  ])("recusa o formato %s", (link) => {
    expect(parseCallback(link)).toBeNull();
  });

  it("lê o formato exato", () => {
    expect(parseCallback(callback("s"))).toEqual({ code: CODE, state: "s" });
  });

  it("acha o link entre os argumentos do Windows", () => {
    const link = callback("s");
    expect(findDeepLink(["Otto.exe", "--x", link, "--original-process-start-time=1"])).toBe(link);
    expect(findDeepLink(["Otto.exe", "--x"])).toBeNull();
  });
});

describe("link de outra janela", () => {
  it("reconhece o pedido que esta cópia não fez, com ou sem pedido em andamento", () => {
    const { signIn } = setup();
    expect(signIn.isForeign(callback("x".repeat(43)))).toBe(true);
    const { state } = signIn.begin();
    expect(signIn.isForeign(callback("x".repeat(43)))).toBe(true);
    expect(signIn.accept(callback(state))).not.toBeNull();
  });

  it("fica calada para o próprio pedido usado, trocado, cancelado ou vencido", () => {
    const { signIn, pass } = setup();
    const used = signIn.begin().state;
    signIn.accept(callback(used));
    const replaced = signIn.begin().state;
    const cancelled = signIn.begin().state;
    signIn.cancel();
    const expired = signIn.begin().state;
    pass(SIGN_IN_TTL_MS);
    for (const state of [used, replaced, cancelled, expired]) {
      expect(signIn.isForeign(callback(state))).toBe(false);
    }
  });

  it("não avisa sobre um link fora do formato", () => {
    const { signIn } = setup();
    expect(signIn.isForeign("otto://auth/callback?code=curto&state=x")).toBe(false);
    expect(signIn.isForeign("otto://outra/coisa")).toBe(false);
  });
});

describe("botão do site", () => {
  it("reconhece só /desktop/login na origem do Otto", () => {
    expect(signInAction(startLink(ORIGIN), ORIGIN)).toBe("start");
    expect(signInAction(cancelLink(ORIGIN), ORIGIN)).toBe("cancel");
    for (const url of [
      `${ORIGIN}/login`,
      `${ORIGIN}/desktop/login/x`,
      "https://example.test/desktop/login",
      "http://useotto.vercel.app/desktop/login",
      `blob:${ORIGIN}/desktop/login`,
      "lixo",
    ]) {
      expect(signInAction(url, ORIGIN)).toBeNull();
    }
  });

  it("manda ao navegador o state e o resumo, nunca o segredo", () => {
    const { signIn } = setup();
    const attempt = signIn.begin();
    const url = new URL(browserSignInUrl(ORIGIN, attempt));
    expect(url.origin).toBe(ORIGIN);
    expect([...url.searchParams.keys()]).toEqual(["state", "code_challenge"]);
    const grant = signIn.accept(callback(attempt.state));
    expect(url.href).not.toContain(grant?.verifier);
  });
});

describe("troca do código", () => {
  const grant = { code: "c", verifier: "v" };

  const answer = (status: number, body: unknown = null) => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => {
      if (body === null) throw new Error("sem corpo");
      return body;
    },
  });
  const exchange = (status: number, body?: unknown) =>
    exchangeCode(async () => answer(status, body), ORIGIN, grant);

  it("vai por POST, no corpo, com cabeçalho próprio e sem seguir redirecionamento", async () => {
    let seen: [string, RequestInit] | undefined;
    const result = await exchangeCode(
      async (url, init) => {
        seen = [url, init];
        return answer(204);
      },
      ORIGIN,
      grant,
    );
    expect(result).toEqual({ ok: true, email: null });
    const [url, init] = seen ?? ["", {}];
    expect(new URL(url).search).toBe("");
    expect(init.method).toBe("POST");
    expect(init.redirect).toBe("error");
    expect(init.headers).toMatchObject({ "x-otto-desktop": "1" });
    expect(JSON.parse(String(init.body))).toEqual({ code: "c", code_verifier: "v" });
  });

  it("devolve a conta que entrou, só se parecer um e-mail", async () => {
    expect(await exchange(200, { email: "fulana@example.test" })).toEqual({
      ok: true,
      email: "fulana@example.test",
    });
    for (const email of ["sem arroba", "a@b\nc", "a b@example.test", 7, undefined]) {
      expect(await exchange(200, { email })).toEqual({ ok: true, email: null });
    }
  });

  it("falha sem lançar erro quando o site recusa ou a rede cai", async () => {
    expect(await exchange(400, { error: "invalid_code" })).toEqual({ ok: false, busy: false });
    expect(await exchange(403, { error: "forbidden" })).toEqual({ ok: false, busy: false });
    expect(await exchange(429, { error: "rate_limited" })).toEqual({ ok: false, busy: true });
    const offline = await exchangeCode(
      async () => {
        throw new Error("sem rede");
      },
      ORIGIN,
      grant,
    );
    expect(offline).toEqual({ ok: false, busy: false });
  });
});
