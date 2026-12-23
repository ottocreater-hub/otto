import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ isAuthenticated: false }));

vi.mock("@/lib/supabase/proxy", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/supabase/proxy")>();
  return {
    ...original,
    updateSession: async () => ({
      response: NextResponse.next(),
      isAuthenticated: session.isAuthenticated,
    }),
  };
});

import { proxy } from "./proxy";

function request(path: string, headers: Record<string, string> = {}) {
  return new NextRequest(`http://localhost:3000${path}`, { headers });
}

function location(response: Response): string | null {
  const value = response.headers.get("location");
  return value ? new URL(value).pathname + new URL(value).search : null;
}

function rewrittenTo(response: Response): string | null {
  const value = response.headers.get("x-middleware-rewrite");
  return value ? new URL(value).pathname : null;
}

beforeEach(() => {
  session.isAuthenticated = false;
  delete process.env.DINO_TRUSTED_COUNTRY_HEADER;
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("proxy: raiz /", () => {
  it("307 para o idioma do cookie, nunca cacheável", async () => {
    const response = await proxy(
      request("/", { cookie: "dino_locale=es", "accept-language": "pt-BR" }),
    );
    expect(response.status).toBe(307);
    expect(location(response)).toBe("/es");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("vary")).toBe("Cookie, Accept-Language");
  });

  it("Accept-Language decide quando não há cookie nem cabeçalho de país configurado", async () => {
    const response = await proxy(request("/", { "accept-language": "pt-BR,pt;q=0.9" }));
    expect(location(response)).toBe("/pt");
  });

  it("cookie com valor fora da lista é ignorado", async () => {
    const response = await proxy(
      request("/", { cookie: "dino_locale=fr", "accept-language": "es" }),
    );
    expect(location(response)).toBe("/es");
  });

  it("sem sinal nenhum: inglês", async () => {
    expect(location(await proxy(request("/")))).toBe("/en");
  });

  it("cabeçalho de país só vale com DINO_TRUSTED_COUNTRY_HEADER definido", async () => {
    const sem = await proxy(request("/", { "x-test-country": "BR", "accept-language": "en" }));
    expect(location(sem)).toBe("/en");

    vi.stubEnv("DINO_TRUSTED_COUNTRY_HEADER", "x-test-country");
    const com = await proxy(request("/", { "x-test-country": "BR", "accept-language": "en" }));
    expect(location(com)).toBe("/pt");
    expect(com.headers.get("vary")).toBe("Cookie, Accept-Language, x-test-country");
  });

  it("país forjado fora do formato AA é ignorado", async () => {
    vi.stubEnv("DINO_TRUSTED_COUNTRY_HEADER", "x-test-country");
    const response = await proxy(
      request("/", { "x-test-country": "br; x", "accept-language": "es" }),
    );
    expect(location(response)).toBe("/es");
  });

  it("nome de cabeçalho inválido na env é descartado", async () => {
    vi.stubEnv("DINO_TRUSTED_COUNTRY_HEADER", "x test\ncountry");
    const response = await proxy(request("/", { "accept-language": "es" }));
    expect(location(response)).toBe("/es");
  });

  it("/waitlist (URL antiga) vira 308 para /{idioma}/waitlist", async () => {
    const response = await proxy(request("/waitlist", { "accept-language": "es" }));
    expect(response.status).toBe(308);
    expect(location(response)).toBe("/es/waitlist");
  });
});

describe("proxy: páginas com prefixo", () => {
  it.each(["/en", "/es", "/pt"])("%s segue sem redirect", async (path) => {
    const response = await proxy(request(path));
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it.each(["/en/nada", "/pt/a/b", "/pt/waitlist"])(
    "%s não existe: vai para a 404 do idioma, sem redirect",
    async (path) => {
      const response = await proxy(request(path));
      expect(response.headers.get("location")).toBeNull();
      expect(rewrittenTo(response)).toBe(`/${path.split("/")[1]}/missing`);
    },
  );

  it("endereço sem prefixo que não existe: a 404 no idioma da pessoa", async () => {
    const response = await proxy(request("/nada-aqui", { "accept-language": "es" }));
    expect(rewrittenTo(response)).toBe("/es/missing");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("/pt/signup grava o cookie de idioma e vai para /signup (308)", async () => {
    const response = await proxy(request("/pt/signup"));
    expect(response.status).toBe(308);
    expect(location(response)).toBe("/signup");
    const cookie = response.cookies.get("dino_locale");
    expect(cookie?.value).toBe("pt-BR");
    expect(cookie?.path).toBe("/");
    expect(cookie?.sameSite).toBe("lax");
  });

  it.each<Record<string, string>>([
    { "next-router-prefetch": "1" },
    { purpose: "prefetch" },
    { "sec-purpose": "prefetch;prerender" },
    { "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" },
    { "sec-fetch-mode": "same-origin" },
    { "sec-fetch-dest": "empty" },
  ])("prefetch %j não grava o cookie de idioma (só navegação real ou seletor)", async (headers) => {
    const response = await proxy(request("/pt/login", { ...headers, cookie: "dino_locale=es" }));
    expect(response.status).toBe(308);
    expect(location(response)).toBe("/login");
    expect(response.cookies.get("dino_locale")).toBeUndefined();
    expect(response.headers.getSetCookie().join(";")).not.toContain("dino_locale");
  });

  it.each<Record<string, string>>([
    {},
    { "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" },
    { "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", "sec-fetch-site": "none" },
  ])("navegação real em /pt/login %j grava o cookie", async (headers) => {
    const response = await proxy(request("/pt/login", { ...headers, cookie: "dino_locale=es" }));
    expect(response.cookies.get("dino_locale")?.value).toBe("pt-BR");
  });

  it("/es/board mantém a query ao tirar o prefixo", async () => {
    const response = await proxy(request("/es/board?updated=1"));
    expect(location(response)).toBe("/board?updated=1");
    expect(response.cookies.get("dino_locale")?.value).toBe("es");
  });
});

describe("proxy: auth e app sem prefixo", () => {
  it("/login faz rewrite interno para o idioma do cookie, privado", async () => {
    const response = await proxy(request("/login", { cookie: "dino_locale=pt-BR" }));
    expect(rewrittenTo(response)).toBe("/pt/login");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("vary")).toContain("Cookie");
  });

  it("sem sessão, /board manda para /login com next", async () => {
    const response = await proxy(request("/board?x=1"));
    expect(location(response)).toBe("/login?next=%2Fboard%3Fx%3D1");
  });

  it("com sessão, /login vai para o app", async () => {
    session.isAuthenticated = true;
    const response = await proxy(request("/login"));
    expect(location(response)).toBe("/today");
  });

  it("com sessão, /board faz rewrite para o idioma da pessoa", async () => {
    session.isAuthenticated = true;
    const response = await proxy(request("/board", { "accept-language": "es-MX" }));
    expect(rewrittenTo(response)).toBe("/es/board");
  });
});

describe("proxy: rotas sem idioma", () => {
  it.each(["/api/mcp", "/api/mcp/cards"])(
    "%s passa sem tocar na sessão nem no idioma",
    async (p) => {
      const response = await proxy(
        request(p, { cookie: "sb-x-auth-token=abc", "accept-language": "es" }),
      );
      expect(response.headers.get("location")).toBeNull();
      expect(response.headers.get("x-middleware-rewrite")).toBeNull();
      expect(response.headers.get("set-cookie")).toBeNull();
    },
  );

  it.each(["/api/cards", "/auth/callback", "/robots.txt"])("%s passa direto", async (path) => {
    const response = await proxy(request(path));
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
  });
});

/**
 * Segue os redirects como um navegador (carregando os cookies) até a resposta virar uma página
 * (rewrite ou passagem direta). O Next não roda o proxy de novo sobre o caminho reescrito, então
 * rewrite é o fim da cadeia; o que importa aqui é que nunca haja redirect para o próprio caminho.
 */
async function follow(path: string, headers: Record<string, string> = {}) {
  const hops: string[] = [path];
  const jar = new Map<string, string>();
  for (let i = 0; i < 6; i++) {
    const current = hops[hops.length - 1]!;
    const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
    const response = await proxy(
      request(current, {
        ...headers,
        ...(cookie ? { cookie: [headers.cookie, cookie].filter(Boolean).join("; ") } : {}),
      }),
    );
    for (const c of response.headers.getSetCookie()) {
      const [pair] = c.split(";");
      const [name, value] = pair!.split("=");
      if (name === "dino_locale") jar.set(name, value ?? "");
    }
    const next = location(response);
    if (!next) return { hops, final: rewrittenTo(response) ?? current };
    hops.push(next);
  }
  throw new Error(`loop de redirects: ${hops.join(" -> ")}`);
}

describe("proxy: sem loop de redirects (guarda do 308 /login -> /login)", () => {
  it.each(["/login", "/signup", "/forgot-password", "/reset-password", "/confirm"])(
    "%s sem sessão termina em rewrite, sem nenhum redirect",
    async (path) => {
      const variants: Record<string, string>[] = [
        {},
        { cookie: "dino_locale=pt-BR" },
        { "accept-language": "es" },
      ];
      for (const headers of variants) {
        const { hops, final } = await follow(path, headers);
        expect(hops).toEqual([path]);
        expect(final).toMatch(new RegExp(`^/(en|es|pt)${path}$`));
      }
    },
  );

  it("/board sem sessão vai uma vez para /login e para ali", async () => {
    const { hops, final } = await follow("/board", { cookie: "dino_locale=es" });
    expect(hops).toEqual(["/board", "/login?next=%2Fboard"]);
    expect(final).toBe("/es/login");
  });

  it("/board com sessão termina em rewrite, sem redirect", async () => {
    session.isAuthenticated = true;
    const { hops, final } = await follow("/board", { cookie: "dino_locale=pt-BR" });
    expect(hops).toEqual(["/board"]);
    expect(final).toBe("/pt/board");
  });

  it("/pt/board (link com prefixo) sai do prefixo uma vez e termina em rewrite", async () => {
    session.isAuthenticated = true;
    const { hops, final } = await follow("/pt/board");
    expect(hops).toEqual(["/pt/board", "/board"]);
    expect(final).toBe("/pt/board");
  });
});

describe("proxy: pedido do aplicativo abandonado", () => {
  const pending = `/desktop/authorize?state=${"s".repeat(32)}&code_challenge=${"c".repeat(43)}`;
  const cookie = `otto-desktop-next=${encodeURIComponent(pending)}`;
  const withNext = `/login?next=${encodeURIComponent(pending)}`;

  /** Os `Sec-Fetch-*` de uma navegação de verdade; `site` diz de onde ela veio. */
  const navigation = (site: string) => ({
    cookie,
    "sec-fetch-mode": "navigate",
    "sec-fetch-dest": "document",
    "sec-fetch-site": site,
  });

  const forgot = (response: Response) =>
    /otto-desktop-next=;/.test(response.headers.get("set-cookie") ?? "");

  it.each([
    ["endereço digitado ou favorito", "/login", "none"],
    ["link de outro site", "/login", "cross-site"],
    ["criar conta digitado", "/signup", "none"],
    ["recuperar senha digitado", "/forgot-password", "none"],
    ["login com outro destino", "/login?next=%2Fboard", "none"],
    ["início do site", "/pt", "same-origin"],
    ["raiz", "/", "none"],
    ["tela do app", "/today", "none"],
    ["tela do app por link interno", "/board", "same-origin"],
  ])("esquece o pedido: %s", async (_name, path, site) => {
    expect(forgot(await proxy(request(path, navigation(site))))).toBe(true);
  });

  it.each([
    ["o aplicativo abrindo o navegador", pending, "none"],
    ["o login que veio desse pedido", withNext, "none"],
    ["recarregar criar conta depois do link interno", "/signup", "same-origin"],
    ["voltar ao login por link interno", "/login", "same-origin"],
    ["link de e-mail vencido", "/login?error=link_expired", "cross-site"],
    ["link de e-mail que pede Continuar", "/confirm", "cross-site"],
    ["nova senha", "/reset-password", "same-origin"],
    ["volta do e-mail", "/auth/callback?code=x", "cross-site"],
  ])("guarda o pedido: %s", async (_name, path, site) => {
    expect(forgot(await proxy(request(path, navigation(site))))).toBe(false);
  });

  it("pré-carregamento, chamada de dados e POST não esquecem nada", async () => {
    const fetched = { ...navigation("same-origin"), "sec-fetch-mode": "cors" };
    expect(forgot(await proxy(request("/pt", { ...fetched, "sec-fetch-dest": "empty" })))).toBe(
      false,
    );
    expect(
      forgot(await proxy(request("/pt", { ...navigation("none"), purpose: "prefetch" }))),
    ).toBe(false);
    const post = new NextRequest("http://localhost:3000/login", {
      method: "POST",
      headers: navigation("same-origin"),
    });
    expect(forgot(await proxy(post))).toBe(false);
  });

  it("navegador sem Sec-Fetch não perde o pedido na tela de login", async () => {
    expect(forgot(await proxy(request("/login", { cookie })))).toBe(false);
  });

  it("sem pedido guardado não mexe em cookie", async () => {
    const response = await proxy(request("/login", { ...navigation("none"), cookie: "" }));
    expect(forgot(response)).toBe(false);
  });
});
