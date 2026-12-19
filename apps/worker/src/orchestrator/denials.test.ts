import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { hasDenial, parseDenialLines, readDenialLog, readDenials } from "./denials";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "denials-orch-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const line = (ts: Date, host: string, port: number) =>
  JSON.stringify({ ts: ts.toISOString(), host, port, reason: "blocked_ip" });

describe("registro de negações", () => {
  it("lê só entradas desde o início do scan, ignora lixo e linhas partidas", () => {
    const now = Date.now();
    const text = [
      line(new Date(now - 60_000), "velho.test", 443),
      "{linha partida",
      "",
      JSON.stringify({ ts: "não é data", host: "x", port: 1, reason: "r" }),
      line(new Date(now), "novo.test", 443),
    ].join("\n");
    const result = parseDenialLines(text, now - 1_000);
    expect(result.map((d) => d.host)).toEqual(["novo.test"]);
  });

  it("junta o arquivo atual com o .1 (logo após uma rotação)", async () => {
    const path = join(dir, "denials.jsonl");
    const now = new Date();
    await writeFile(`${path}.1`, `${line(now, "a.test", 80)}\n`);
    await writeFile(path, `${line(now, "b.test", 443)}\n`);
    const denials = await readDenials(path, Date.now() - 5_000);
    expect(hasDenial(denials, "a.test", 80)).toBe(true);
    expect(hasDenial(denials, "b.test", 443)).toBe(true);
    expect(hasDenial(denials, "b.test", 80)).toBe(false);
  });

  it("arquivo ausente vira lista vazia (nunca presume bloqueio)", async () => {
    expect(await readDenials(join(dir, "nao-existe.jsonl"), 0)).toEqual([]);
  });

  it("compara host sem diferenciar maiúsculas, colchetes nem ponto final", () => {
    const denials = parseDenialLines(line(new Date(), "[::1]", 443), 0);
    expect(hasDenial(denials, "::1", 443)).toBe(true);
    const d2 = parseDenialLines(line(new Date(), "exemplo.test", 80), 0);
    expect(hasDenial(d2, "EXEMPLO.test.", 80)).toBe(true);
  });
});

describe("cobertura do registro com rotação (plano 7.15)", () => {
  const MAX_BYTES = 4096;
  /** Mesmo comportamento do proxy: passou do teto, o atual vira `.1` (o `.1` anterior some) e recomeça. */
  async function appendLikeProxy(path: string, text: string): Promise<number> {
    const { appendFile, rename, stat } = await import("node:fs/promises");
    const size = await stat(path).then(
      (s) => s.size,
      () => 0,
    );
    let rotations = 0;
    if (size > 0 && size + Buffer.byteLength(text) > MAX_BYTES) {
      await rename(path, `${path}.1`);
      rotations = 1;
    }
    await appendFile(path, text);
    return rotations;
  }
  const fill = (ts: Date, n: number, tag: string) =>
    Array.from({ length: n }, (_, i) => `${line(ts, `${tag}${i}.test`, 443)}\n`).join("");

  it("sem rotação (só o arquivo atual, mesmo que a 1ª linha seja posterior ao scan): completo", async () => {
    const path = join(dir, "denials.jsonl");
    const scanStart = Date.now() - 60_000;
    await writeFile(path, `${line(new Date(), "a.test", 443)}\n`);
    const log = await readDenialLog(path, scanStart);
    expect(log.complete).toBe(true);
    expect(hasDenial(log.records, "a.test", 443)).toBe(true);
  });

  it("nenhum arquivo: completo e vazio (nada foi negado)", async () => {
    expect(await readDenialLog(join(dir, "nada.jsonl"), 0)).toEqual({
      records: [],
      complete: true,
    });
  });

  it("1 rotação com o `.1` começando ANTES do scan: completo", async () => {
    const path = join(dir, "denials.jsonl");
    const scanStart = Date.now();
    await writeFile(`${path}.1`, fill(new Date(scanStart - 30_000), 3, "antes"));
    await writeFile(path, fill(new Date(scanStart + 1_000), 3, "depois"));
    const log = await readDenialLog(path, scanStart);
    expect(log.complete).toBe(true);
    expect(hasDenial(log.records, "depois0.test", 443)).toBe(true);
  });

  it("2 rotações durante o scan: a linha mais antiga disponível é posterior ao início e o resultado é incompleto", async () => {
    const path = join(dir, "denials.jsonl");
    const scanStart = Date.now();
    // Negação do início do scan, que será perdida.
    let rotations = await appendLikeProxy(
      path,
      `${line(new Date(scanStart + 10), "alvo.test", 443)}\n`,
    );
    // Enche com um alvo hostil até passar por duas rotações.
    const batch = fill(new Date(scanStart + 500), 8, "ruido");
    while (rotations < 2) {
      rotations += await appendLikeProxy(path, batch);
    }
    const log = await readDenialLog(path, scanStart);
    expect(hasDenial(log.records, "alvo.test", 443)).toBe(false); // linha realmente perdida
    expect(log.complete).toBe(false);
  });

  it("depois de 1 rotação com a linha do scan no `.1`, ainda acha a negação e é completo se o `.1` começa antes", async () => {
    const path = join(dir, "denials.jsonl");
    const scanStart = Date.now();
    await writeFile(
      path,
      fill(new Date(scanStart - 5_000), 1, "velho") +
        `${line(new Date(scanStart + 10), "alvo.test", 443)}\n`,
    );
    await appendLikeProxy(path, fill(new Date(scanStart + 20), 100, "x")); // força a 1ª rotação
    const log = await readDenialLog(path, scanStart);
    expect(await readFile(`${path}.1`, "utf8")).toContain("alvo.test");
    expect(hasDenial(log.records, "alvo.test", 443)).toBe(true);
    expect(log.complete).toBe(true);
  });

  it("`.1` existe mas está vazio: incompleto", async () => {
    const path = join(dir, "denials.jsonl");
    await writeFile(`${path}.1`, "");
    await writeFile(path, `${line(new Date(), "a.test", 443)}\n`);
    expect((await readDenialLog(path, Date.now() - 1_000)).complete).toBe(false);
  });

  it("arquivo ilegível (diretório no lugar do arquivo): incompleto", async () => {
    const path = join(dir, "denials.jsonl");
    await mkdir(path);
    expect((await readDenialLog(path, Date.now())).complete).toBe(false);
  });
});
