import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
// @ts-expect-error script .mjs sem tipos
import { buildLabConfig, parseJsonc, PORTS, PROJECT } from "../../../../tools/social-lab/lab.mjs";
import {
  assertLabEnvironment,
  createFakeProvider,
  isLoopbackCallback,
  isTestEmail,
  LAB_CLIENT_ID,
  // @ts-expect-error script .mjs sem tipos
} from "../../../../tools/social-lab/provider.mjs";

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const CONFIG = readFileSync(join(ROOT, "supabase", "config.jsonc"), "utf8");
const CALLBACK = "http://127.0.0.1:56321/auth/v1/callback";

describe("provedor falso: fora do produto", () => {
  it("o projeto publicado não liga Google nem GitHub a um endereço falso", () => {
    const external = parseJsonc(CONFIG).auth.external;
    expect(external.google).toBeUndefined();
    expect(external.github).toBeUndefined();
    expect(CONFIG).not.toContain("otto-lab");
    expect(CONFIG).not.toContain("github.localhost");
  });

  it("não sobe para a Vercel e nenhum código do produto o importa", () => {
    expect(readFileSync(join(ROOT, ".vercelignore"), "utf8").split("\n")).toContain(
      "tools/social-lab",
    );
    const sources = ["apps", "packages"]
      .flatMap((group) =>
        readdirSync(join(ROOT, group)).map((name) => join(ROOT, group, name, "src")),
      )
      .concat(join(ROOT, "supabase", "functions"))
      .flatMap((folder) => {
        try {
          return readdirSync(folder, { recursive: true, withFileTypes: true })
            .filter((entry) => entry.isFile() && /\.[cm]?[jt]sx?$/.test(entry.name))
            .map((entry) => join(entry.parentPath, entry.name));
        } catch {
          return [];
        }
      });
    expect(sources.length).toBeGreaterThan(100);
    const offenders = sources.filter((file) =>
      /social-lab|otto-lab-/.test(readFileSync(file, "utf8")),
    );
    expect(offenders).toEqual([]);
  });

  it("recusa produção e Vercel", () => {
    for (const env of [{ NODE_ENV: "production" }, { VERCEL: "1" }, { VERCEL_ENV: "preview" }]) {
      expect(() => assertLabEnvironment(env)).toThrow();
      expect(() => createFakeProvider({ env })).toThrow();
    }
    expect(() => assertLabEnvironment({ NODE_ENV: "test" })).not.toThrow();
  });

  it("só devolve para um Auth deste computador", () => {
    expect(isLoopbackCallback(CALLBACK)).toBe(true);
    for (const url of [
      "https://mrjlgelcwwsdtkzbcohx.supabase.co/auth/v1/callback",
      "http://127.0.0.1.evil.example/auth/v1/callback",
      "https://127.0.0.1/auth/v1/callback",
      "http://127.0.0.1:56321/outra",
      "",
    ]) {
      expect(isLoopbackCallback(url)).toBe(false);
    }
  });

  it("só aceita e-mail de teste", () => {
    for (const email of ["a@example.test", "b@empresa.example.test", "otto-teste.1@gmail.com"]) {
      expect(isTestEmail(email)).toBe(true);
    }
    for (const email of ["pessoa@gmail.com", "a@example.com", "a@example.test.evil.com", ""]) {
      expect(isTestEmail(email)).toBe(false);
    }
  });
});

describe("laboratório: configuração", () => {
  const config = buildLabConfig(CONFIG);

  it("usa projeto e portas próprios, longe do Supabase da equipe", () => {
    const team = parseJsonc(CONFIG);
    expect(config.project_id).toBe(PROJECT);
    expect(config.project_id).not.toBe(team.project_id);
    expect([config.api.port, config.db.port]).not.toContain(team.api.port);
    expect([config.api.port, config.db.port]).not.toContain(team.db.port);
  });

  it("liga os dois provedores falsos só em endereços locais", () => {
    expect(config.auth.external.github.url).toBe(`http://github.localhost:${PORTS.provider}`);
    for (const provider of [config.auth.external.github, config.auth.external.google]) {
      expect(provider.client_id).toBe(LAB_CLIENT_ID);
      expect(isLoopbackCallback(provider.redirect_uri)).toBe(true);
    }
    expect(config.auth.enable_manual_linking).toBe(false);
  });

  it("imita produção sem confirmação de e-mail, salvo quando pedido", () => {
    expect(config.auth.email.enable_confirmations).toBe(false);
    expect(buildLabConfig(CONFIG, { confirmEmail: true }).auth.email.enable_confirmations).toBe(
      true,
    );
  });
});

describe("provedor falso: GitHub", () => {
  const provider = createFakeProvider({ env: {} });
  let base = "";

  beforeAll(async () => {
    base = `http://127.0.0.1:${await provider.listen(0)}`;
  });
  afterAll(() => provider.close());

  const choose = async (fields: Record<string, string>) => {
    const response = await fetch(`${base}/login/oauth/authorize`, {
      method: "POST",
      redirect: "manual",
      body: new URLSearchParams({
        client_id: LAB_CLIENT_ID,
        redirect_uri: CALLBACK,
        state: "estado",
        email: "a@example.test",
        verified: "on",
        outcome: "ok",
        ...fields,
      }),
    });
    const location = response.headers.get("location");
    return { status: response.status, back: location ? new URL(location).searchParams : null };
  };

  const token = (code: string) =>
    fetch(`${base}/login/oauth/access_token`, {
      method: "POST",
      body: new URLSearchParams({ code }),
    });

  const read = async (path: string, access: string) =>
    fetch(`${base}${path}`, { headers: { authorization: `Bearer ${access}` } });

  it("entrega os e-mails escolhidos, com o código valendo uma vez", async () => {
    const { back } = await choose({ verified: "", second_email: "b@example.test" });
    expect(back?.get("state")).toBe("estado");
    const code = back?.get("code") ?? "";
    const { access_token } = await (await token(code)).json();
    expect(await (await read("/api/v3/user/emails", access_token)).json()).toEqual([
      { email: "a@example.test", primary: true, verified: false },
      { email: "b@example.test", primary: false, verified: false },
    ]);
    expect((await token(code)).status).toBe(400);
  });

  it("cancela e falha como foi pedido", async () => {
    expect((await choose({ outcome: "cancel" })).back?.get("error")).toBe("access_denied");
    expect((await choose({ outcome: "error" })).back?.get("error")).toBe("server_error");

    const failToken = (await choose({ outcome: "fail-token" })).back?.get("code") ?? "";
    expect((await token(failToken)).status).toBe(400);
    expect((await token(failToken)).status).toBe(400);

    const failProfile = (await choose({ outcome: "fail-profile" })).back?.get("code") ?? "";
    const { access_token } = await (await token(failProfile)).json();
    expect((await read("/api/v3/user", access_token)).status).toBe(500);
  });

  it("recusa e-mail real e retorno fora do computador", async () => {
    expect(await choose({ email: "pessoa@gmail.com" })).toEqual({ status: 400, back: null });
    expect(await choose({ redirect_uri: "https://projeto.supabase.co/auth/v1/callback" })).toEqual({
      status: 400,
      back: null,
    });
  });
});
