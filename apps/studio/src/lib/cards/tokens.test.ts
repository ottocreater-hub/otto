import { describe, expect, it } from "vitest";
import {
  TOKEN_PLACEHOLDER,
  claudeCodeCommand,
  claudeDesktopConfig,
  connectionStatus,
  isConnected,
  shellQuote,
  type ApiTokenRow,
} from "./tokens";

const row = (over: Partial<ApiTokenRow>): ApiTokenRow => ({
  id: "1",
  name: "n",
  prefix: "dino_abcd1234",
  created_at: "2026-12-16T09:00:00Z",
  last_used_at: null,
  revoked_at: null,
  ...over,
});

describe("connectionStatus / isConnected", () => {
  it("token ativo já usado = conectado, mesmo que o uso seja antigo", () => {
    const old = row({ last_used_at: "2026-12-14T08:00:00Z" });
    expect(connectionStatus([old])).toEqual({
      state: "connected",
      lastUsedAt: "2026-12-14T08:00:00Z",
    });
    expect(isConnected([old])).toBe(true);
    expect(isConnected([row({ last_used_at: "2026-12-16T09:30:00Z" })])).toBe(true);
  });

  it("token ativo nunca usado = aguardando o primeiro uso", () => {
    expect(connectionStatus([row({})])).toEqual({ state: "waiting", lastUsedAt: null });
    expect(isConnected([row({})])).toBe(false);
  });

  it("sem token ativo = nenhum; token revogado não conta, nem usado", () => {
    expect(connectionStatus([])).toEqual({ state: "none", lastUsedAt: null });
    const revoked = row({
      last_used_at: "2026-12-16T09:55:00Z",
      revoked_at: "2026-12-16T09:56:00Z",
    });
    expect(connectionStatus([revoked])).toEqual({ state: "none", lastUsedAt: null });
    expect(connectionStatus([revoked, row({ id: "2" })]).state).toBe("waiting");
  });

  it("o último uso é o mais recente entre os tokens ativos, comparando instantes (fusos)", () => {
    const status = connectionStatus([
      row({ id: "1", last_used_at: "2026-12-16T09:00:00+00:00" }),
      row({ id: "2", last_used_at: "2026-12-16T07:30:00-03:00" }), // 10:30 UTC
      row({ id: "3", last_used_at: "2026-12-16T11:59:00Z", revoked_at: "2026-12-16T12:00:00Z" }),
    ]);
    expect(status).toEqual({ state: "connected", lastUsedAt: "2026-12-16T07:30:00-03:00" });
  });
});

describe("comandos de instalação", () => {
  it("shellQuote protege caminhos com espaço e aspas", () => {
    expect(shellQuote("/usr/bin/node")).toBe("/usr/bin/node");
    expect(shellQuote("/Users/a b/node")).toBe("'/Users/a b/node'");
    expect(shellQuote("it's")).toBe(`'it'\\''s'`);
  });

  it("comando do Claude Code usa o marcador, nunca um token real", () => {
    const cmd = claudeCodeCommand({
      node: "/n/node",
      file: "/r/dino-mcp.mjs",
      apiUrl: "http://localhost:3000",
    });
    expect(cmd).toContain(`DINO_TOKEN=${TOKEN_PLACEHOLDER}`);
    expect(cmd).toContain("-- /n/node /r/dino-mcp.mjs");
  });

  it("config do Claude Desktop é JSON válido", () => {
    const cfg = claudeDesktopConfig({
      node: "/n/no de",
      file: "/r/x.mjs",
      apiUrl: "http://localhost:3000",
    });
    const parsed = JSON.parse(cfg.replace(TOKEN_PLACEHOLDER, "tok"));
    expect(parsed.mcpServers.otto.command).toBe("/n/no de");
    expect(parsed.mcpServers.otto.env.DINO_TOKEN).toBe("tok");
  });
});
