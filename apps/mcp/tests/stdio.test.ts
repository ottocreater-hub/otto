import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/** Teste de ponta a ponta: o bundle real (`dist/dino-mcp.mjs`) falando MCP por stdio, como o Claude faz. */
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const bundle = resolve(root, "dist/dino-mcp.mjs");
const TOKEN = "dino_0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

let api: Server;
let apiUrl = "";
const seen: { url: string; auth: string | undefined }[] = [];

beforeAll(async () => {
  execFileSync("pnpm", ["build"], { cwd: root, stdio: "pipe" });
  api = createServer((req, res) => {
    seen.push({ url: req.url ?? "", auth: req.headers.authorization });
    res.writeHead(200, { "content-type": "application/json" });
    res.end(
      JSON.stringify(
        req.url?.includes("whoami") ? { ok: true, cards: 0, today: "2026-12-16" } : { cards: [] },
      ),
    );
  });
  await new Promise<void>((r) => api.listen(0, "127.0.0.1", r));
  apiUrl = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
}, 60_000);
afterAll(() => new Promise<void>((r) => api.close(() => r())));

describe("dino-mcp via stdio", () => {
  it("conecta, lista ferramentas e chama a API com o token; stdout só tem protocolo", async () => {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [bundle],
      env: {
        PATH: process.env.PATH ?? "",
        DINO_TOKEN: TOKEN,
        DINO_API_URL: apiUrl,
      },
      stderr: "pipe",
    });
    let stderr = "";
    transport.stderr?.on("data", (d: Buffer) => (stderr += d.toString()));
    const client = new Client({ name: "e2e", version: "0" });
    await client.connect(transport);
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(6);
    const r = await client.callTool({ name: "list_cards", arguments: {} });
    expect(r.isError).toBeFalsy();
    expect(seen.map((s) => s.url).sort()).toEqual(["/api/mcp/cards", "/api/mcp/whoami"]);
    expect(seen.every((s) => s.auth === `Bearer ${TOKEN}`)).toBe(true);
    await client.close();
    expect(stderr).not.toContain(TOKEN);
  }, 30_000);

  it("token recusado (401): resposta clara ao Claude e token fora de stderr e da resposta", async () => {
    const revoked = createServer((_req, res) => {
      res.writeHead(401, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: { code: "invalid_token", message: "x" } }));
    });
    await new Promise<void>((r) => revoked.listen(0, "127.0.0.1", r));
    try {
      const transport = new StdioClientTransport({
        command: process.execPath,
        args: [bundle],
        env: {
          PATH: process.env.PATH ?? "",
          DINO_TOKEN: TOKEN,
          DINO_API_URL: `http://127.0.0.1:${(revoked.address() as AddressInfo).port}`,
        },
        stderr: "pipe",
      });
      let stderr = "";
      transport.stderr?.on("data", (d: Buffer) => (stderr += d.toString()));
      const client = new Client({ name: "e2e", version: "0" });
      await client.connect(transport);
      const r = await client.callTool({ name: "list_cards", arguments: {} });
      expect(r.isError).toBe(true);
      expect(JSON.stringify(r.content)).toMatch(/revoked/);
      await client.close();
      expect(JSON.stringify(r.content) + stderr).not.toContain(TOKEN);
    } finally {
      await new Promise<void>((r) => revoked.close(() => r()));
    }
  }, 30_000);

  it("add_card_image: manda só os bytes da imagem (nunca o caminho) e recusa arquivo que não é imagem", async () => {
    const tmp = mkdtempSync(join(tmpdir(), "dino-mcp-stdio-"));
    const got: { method?: string; url?: string; type?: string; name?: string; body: Buffer }[] = [];
    const up = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c: Buffer) => chunks.push(c));
      req.on("end", () => {
        got.push({
          method: req.method,
          url: req.url,
          type: req.headers["content-type"],
          name: req.headers["x-dino-file-name"] as string | undefined,
          body: Buffer.concat(chunks),
        });
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            image: { name: "capa.png", mime_type: "image/png", size_bytes: 20, is_cover: true },
          }),
        );
      });
    });
    await new Promise<void>((r) => up.listen(0, "127.0.0.1", r));
    try {
      const png = Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        Buffer.from("corpo"),
      ]);
      const good = join(tmp, "capa.png");
      const fake = join(tmp, "chave.png");
      writeFileSync(good, png);
      writeFileSync(fake, "-----BEGIN OPENSSH PRIVATE KEY----- SEGREDO");
      const transport = new StdioClientTransport({
        command: process.execPath,
        args: [bundle],
        env: {
          PATH: process.env.PATH ?? "",
          DINO_TOKEN: TOKEN,
          DINO_API_URL: `http://127.0.0.1:${(up.address() as AddressInfo).port}`,
        },
        stderr: "pipe",
      });
      let stderr = "";
      transport.stderr?.on("data", (d: Buffer) => (stderr += d.toString()));
      const client = new Client({ name: "e2e", version: "0" });
      await client.connect(transport);
      const id = "00000000-0000-4000-8000-000000000001";

      const ok = await client.callTool({
        name: "add_card_image",
        arguments: { card_id: id, file_path: good },
      });
      expect(ok.isError).toBeFalsy();
      expect(got).toHaveLength(1);
      expect(got[0]).toMatchObject({
        method: "POST",
        url: `/api/mcp/cards/${id}/images`,
        type: "image/png",
        name: "capa.png",
      });
      expect(got[0]!.body.equals(png)).toBe(true);

      const bad = await client.callTool({
        name: "add_card_image",
        arguments: { card_id: id, file_path: fake },
      });
      expect(bad.isError).toBe(true);
      expect(got).toHaveLength(1); // nada saiu do computador
      await client.close();

      const everything =
        JSON.stringify(got) + JSON.stringify(ok.content) + JSON.stringify(bad.content) + stderr;
      expect(everything).not.toContain(tmp);
      expect(everything).not.toContain("SEGREDO");
      expect(everything).not.toContain(TOKEN);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
      await new Promise<void>((r) => up.close(() => r()));
    }
  }, 30_000);

  it("sem token, sai com código 1 e explica em stderr", () => {
    let code = 0;
    let err = "";
    try {
      execFileSync(process.execPath, [bundle], {
        env: { PATH: process.env.PATH ?? "" },
        stdio: "pipe",
      });
    } catch (e) {
      const x = e as { status: number; stderr: Buffer };
      code = x.status;
      err = x.stderr.toString();
    }
    expect(code).toBe(1);
    expect(err).not.toMatch(/dino_[0-9a-f]{8}/);
    expect(err).toMatch(/DINO_TOKEN/);
  });
});
