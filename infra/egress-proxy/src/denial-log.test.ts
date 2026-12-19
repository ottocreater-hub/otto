import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createFileDenialLog } from "./denial-log";

let dir: string;
let path: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "denials-"));
  path = join(dir, "events", "denials.jsonl");
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function lines(file: string): Promise<Array<{ host: string }>> {
  const text = await readFile(file, "utf8").catch(() => "");
  return text
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as { host: string });
}

describe("registro de negações com teto", () => {
  it("sem passar do teto, só acrescenta no mesmo arquivo", async () => {
    const log = createFileDenialLog(path, () => undefined, { maxBytes: 100_000 });
    await log.record({ host: "a.example", port: 443, reason: "blocked_ip" });
    await log.record({ host: "b.example", port: 80, reason: "blocked_ip" });
    expect((await lines(path)).map((l) => l.host)).toEqual(["a.example", "b.example"]);
    expect(await lines(`${path}.1`)).toEqual([]);
  });

  it("passou do teto: o arquivo vira .1 e recomeça, sem linha partida nem perdida no meio", async () => {
    const maxBytes = 700;
    const log = createFileDenialLog(path, () => undefined, { maxBytes });
    // Gravações concorrentes: a fila precisa impedir rotação entre dois appends.
    await Promise.all(
      Array.from({ length: 50 }, (_v, i) =>
        log.record({ host: `h${i}.example`, port: 443, reason: "blocked_ip" }),
      ),
    );
    expect((await stat(path)).size).toBeLessThanOrEqual(maxBytes);
    expect((await stat(`${path}.1`)).size).toBeLessThanOrEqual(maxBytes);
    const current = await lines(path);
    const previous = await lines(`${path}.1`);
    expect(current.at(-1)?.host).toBe("h49.example");
    // Os dois arquivos juntos são o final contíguo da sequência, em ordem.
    const hosts = [...previous, ...current].map((l) => Number(/^h(\d+)/.exec(l.host)?.[1]));
    expect(hosts.at(-1)).toBe(49);
    for (let i = 1; i < hosts.length; i++) expect(hosts[i]).toBe((hosts[i - 1] ?? 0) + 1);
  });

  it("continua de onde o arquivo já estava (tamanho vem do disco)", async () => {
    const log = createFileDenialLog(path, () => undefined, { maxBytes: 300 });
    await log.record({ host: "antes.example", port: 443, reason: "blocked_ip" });
    const again = createFileDenialLog(path, () => undefined, { maxBytes: 300 });
    for (let i = 0; i < 4; i++) {
      await again.record({ host: `depois${i}.example`, port: 443, reason: "blocked_ip" });
    }
    expect((await stat(path)).size).toBeLessThanOrEqual(300);
    expect((await lines(`${path}.1`)).length).toBeGreaterThan(0);
  });

  it("erro de gravação não lança e avisa uma mensagem sem caminho nem host", async () => {
    await writeFile(join(dir, "events"), "isto é um arquivo, não uma pasta");
    const messages: string[] = [];
    const log = createFileDenialLog(path, (m) => messages.push(m), { maxBytes: 1000 });
    await expect(
      log.record({ host: "x.example", port: 443, reason: "blocked_ip" }),
    ).resolves.toBeUndefined();
    expect(messages).toEqual(["falha ao gravar o registro de negações"]);
  });
});
