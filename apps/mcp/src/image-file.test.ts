import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GIF, GIF87, JPG, PNG, WEBP } from "./test-fixtures.js";
import { ImageFileError, detectImageType, readImageFile, resolveImagePath } from "./image-file.js";

let dir = "";
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "dino-mcp-img-"));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const put = (name: string, data: Buffer | string) => {
  const p = join(dir, name);
  writeFileSync(p, data);
  return p;
};

describe("detectImageType (pelos bytes)", () => {
  it("reconhece jpg, png, gif (87a e 89a) e webp", () => {
    expect(detectImageType(JPG)).toBe("image/jpeg");
    expect(detectImageType(PNG)).toBe("image/png");
    expect(detectImageType(GIF)).toBe("image/gif");
    expect(detectImageType(GIF87)).toBe("image/gif");
    expect(detectImageType(WEBP)).toBe("image/webp");
  });

  it("recusa o resto: texto, SVG, RIFF que não é WEBP, cabeçalho curto", () => {
    expect(detectImageType(Buffer.from("-----BEGIN OPENSSH PRIVATE KEY-----"))).toBeNull();
    expect(detectImageType(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
    expect(
      detectImageType(Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WAVE")])),
    ).toBeNull();
    expect(detectImageType(Buffer.from([0xff, 0xd8]))).toBeNull();
    expect(detectImageType(Buffer.alloc(0))).toBeNull();
  });
});

describe("resolveImagePath", () => {
  it("expande ~/ e exige caminho absoluto sem curinga", () => {
    expect(resolveImagePath("~/Desktop/capa.png", "/Users/x")).toBe("/Users/x/Desktop/capa.png");
    expect(resolveImagePath("/tmp/capa.png", "/Users/x")).toBe("/tmp/capa.png");
    for (const bad of [
      "",
      "   ",
      "capa.png",
      "./capa.png",
      "../capa.png",
      "/tmp/*.png",
      "/tmp/a?.png",
      "/tmp/a\u0000.png",
    ]) {
      expect(() => resolveImagePath(bad, "/Users/x"), bad).toThrow(ImageFileError);
    }
  });
});

describe("readImageFile", () => {
  it("lê os quatro formatos pelo conteúdo, mesmo com extensão trocada", async () => {
    const cases: [string, Buffer, string][] = [
      ["a.jpg", JPG, "image/jpeg"],
      ["b.png", PNG, "image/png"],
      ["c.gif", GIF, "image/gif"],
      ["d.webp", WEBP, "image/webp"],
      ["e.txt", PNG, "image/png"],
    ];
    for (const [name, data, mime] of cases) {
      const f = await readImageFile(put(name, data));
      expect(f.mimeType).toBe(mime);
      expect(f.name).toBe(name);
      expect(f.bytes.equals(data)).toBe(true);
    }
  });

  it("devolve só o nome do arquivo (nunca a pasta) e limpa quebras de linha", async () => {
    const f = await readImageFile(put("linha1\nlinha2.png", PNG));
    expect(f.name).toBe("linha1 linha2.png");
    expect(f.name).not.toContain(dir);
  });

  it("recusa arquivo que não é imagem sem mostrar o conteúdo", async () => {
    const p = put("chave.png", "-----BEGIN OPENSSH PRIVATE KEY----- SEGREDO");
    const error = (await readImageFile(p).catch((e: unknown) => e)) as Error;
    expect(error).toBeInstanceOf(ImageFileError);
    expect(error.message).not.toContain("SEGREDO");
    expect(error.message).not.toContain(dir);
  });

  it("recusa arquivo vazio, pasta, inexistente e link simbólico", async () => {
    await expect(readImageFile(put("vazio.png", ""))).rejects.toThrow(/empty/);
    const sub = join(dir, "pasta");
    mkdirSync(sub);
    await expect(readImageFile(sub)).rejects.toThrow(/regular image file/);
    await expect(readImageFile(join(dir, "nao-existe.png"))).rejects.toThrow(/not found/);
    const target = put("alvo.png", PNG);
    const link = join(dir, "link.png");
    symlinkSync(target, link);
    await expect(readImageFile(link)).rejects.toThrow(/symbolic link/);
  });

  it("recusa FIFO sem travar", async () => {
    const fifo = join(dir, "fila.png");
    execFileSync("mkfifo", [fifo]);
    await expect(readImageFile(fifo)).rejects.toThrow(/regular image file/);
  });

  it("aceita exatamente 10 MB e recusa 10 MB + 1 byte", async () => {
    const max = 10 * 1024 * 1024;
    const ok = Buffer.concat([PNG, Buffer.alloc(max - PNG.length)]);
    expect((await readImageFile(put("limite.png", ok))).bytes.length).toBe(max);
    const big = Buffer.concat([PNG, Buffer.alloc(max + 1 - PNG.length)]);
    await expect(readImageFile(put("grande.png", big))).rejects.toThrow(/10 MB/);
  });
});
