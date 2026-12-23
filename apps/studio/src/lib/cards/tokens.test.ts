import { describe, expect, it } from "vitest";
import {
  TOKEN_PLACEHOLDER,
  claudeCodeCommand,
  claudeDesktopConfig,
  MCP_REMOTE_PACKAGE,
  connectionStatus,
  isConnected,
  shellQuote,
  type ApiTokenRow,
  createTokenErrorKey,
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

  it("Claude Code: uma linha, pelo endereço do site, com o marcador no lugar do token", () => {
    expect(claudeCodeCommand("https://otto.example.test/api/mcp")).toBe(
      `claude mcp add --scope user --transport http otto https://otto.example.test/api/mcp --header "Authorization: Bearer ${TOKEN_PLACEHOLDER}"`,
    );
  });

  it("Claude Desktop: JSON válido, mcp-remote com versão fixa e token só em env", () => {
    const url = "https://otto.example.test/api/mcp";
    const parsed = JSON.parse(claudeDesktopConfig(url).replace(TOKEN_PLACEHOLDER, "tok"));
    const { command, args, env } = parsed.mcpServers.otto;
    expect(command).toBe("npx");
    expect(MCP_REMOTE_PACKAGE).toMatch(/^mcp-remote@\d+\.\d+\.\d+$/);
    expect(args).toEqual(
      expect.arrayContaining([MCP_REMOTE_PACKAGE, url, "Authorization:${AUTH_HEADER}"]),
    );
    expect(args.join(" ")).not.toContain("tok");
    expect(env).toEqual({ AUTH_HEADER: "Bearer tok" });
  });
});

describe("createTokenErrorKey", () => {
  it.each([
    ["not_authenticated", 403],
    ["permission denied for function create_api_token", 401],
    ["JWT expired", 401],
  ])("sessão encerrada (%s, %i) pede para entrar de novo", (message, status) => {
    expect(createTokenErrorKey({ message }, status)).toBe("reloginError");
  });

  it("limite de tokens e outras falhas seguem com a mensagem própria", () => {
    expect(createTokenErrorKey({ message: "token_limit_reached" }, 400)).toBe("limitError");
    expect(createTokenErrorKey({ message: "Failed to fetch" }, 0)).toBe("createError");
    expect(createTokenErrorKey(null, 200)).toBe("createError");
  });
});
