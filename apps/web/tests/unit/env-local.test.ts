import { describe, expect, it } from "vitest";
// @ts-expect-error script .mjs sem tipos
import { buildEnvLocal, pickPublicStatus } from "../../../../scripts/env-local.mjs";

const SECRET = ["sb", "secret", "_FAKEVALUE123"].join("");
const SERVICE = ["eyJ", "FAKE-SERVICE-JWT"].join("");
const STATUS = [
  'API_URL="http://127.0.0.1:54321"',
  'DB_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres"',
  'PUBLISHABLE_KEY="sb_publishable_FAKE"',
  `SECRET_KEY="${SECRET}"`,
  `SERVICE_ROLE_KEY="${SERVICE}"`,
  'JWT_SECRET="fake-jwt-secret"',
].join("\n");

describe("env:local", () => {
  it("lê só a URL e a chave publishable", () => {
    expect(pickPublicStatus(STATUS)).toEqual({
      url: "http://127.0.0.1:54321",
      publishable: "sb_publishable_FAKE",
    });
  });

  it("aceita a chave antiga ANON_KEY", () => {
    const picked = pickPublicStatus('API_URL="http://x"\nANON_KEY="anon-fake"');
    expect(picked?.publishable).toBe("anon-fake");
  });

  it("devolve null se faltar URL ou chave publishable", () => {
    expect(pickPublicStatus('API_URL="http://x"')).toBeNull();
    expect(pickPublicStatus("")).toBeNull();
  });

  it("o arquivo gerado nunca contém secret, service role nem JWT secret", () => {
    const text = buildEnvLocal(pickPublicStatus(STATUS), "http://localhost:3100");
    expect(text).toContain("NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321");
    expect(text).toContain("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_FAKE");
    expect(text).toContain("NEXT_PUBLIC_SITE_URL=http://localhost:3100");
    for (const secret of [SECRET, SERVICE, "fake-jwt-secret", "postgres:postgres"]) {
      expect(text).not.toContain(secret);
    }
  });
});
