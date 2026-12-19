import { describe, expect, it } from "vitest";
import { MAX_BODY_BYTES, methodNotAllowed, readJsonBody } from "./response";

/** Request com corpo em partes e SEM content-length. `pulled` conta quantas partes o leitor puxou. */
function chunked(parts: string[], pulled: { count: number }, cancelled?: { value: boolean }) {
  const encoder = new TextEncoder();
  let index = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      pulled.count += 1;
      const part = parts[index++];
      if (part === undefined) controller.close();
      else controller.enqueue(encoder.encode(part));
    },
    cancel() {
      if (cancelled) cancelled.value = true;
    },
  });
  return new Request("http://localhost/api/test", {
    method: "POST",
    body,
    // @ts-expect-error `duplex` é exigido para corpo em stream no Node.
    duplex: "half",
  });
}

describe("readJsonBody", () => {
  it("lê JSON válido", async () => {
    const result = await readJsonBody(
      new Request("http://localhost/x", { method: "POST", body: '{"a":1}' }),
    );
    expect(result).toEqual({ ok: true, value: { a: 1 } });
  });

  it("junta partes de um corpo sem content-length", async () => {
    const pulled = { count: 0 };
    const result = await readJsonBody(chunked(['{"a"', ":1", "}"], pulled));
    expect(result).toEqual({ ok: true, value: { a: 1 } });
  });

  it("recusa JSON inválido e corpo vazio", async () => {
    expect(
      (await readJsonBody(new Request("http://localhost/x", { method: "POST", body: "{x" }))).ok,
    ).toBe(false);
    expect((await readJsonBody(new Request("http://localhost/x", { method: "POST" }))).ok).toBe(
      false,
    );
  });

  it("content-length acima do teto: recusa sem ler o corpo", async () => {
    const request = new Request("http://localhost/x", {
      method: "POST",
      headers: { "content-length": String(MAX_BODY_BYTES + 1) },
      body: "{}",
    });
    expect((await readJsonBody(request)).ok).toBe(false);
  });

  it("sem content-length: para de ler e cancela ao passar de 16 KB (não consome o resto)", async () => {
    const part = "x".repeat(4 * 1024);
    const pulled = { count: 0 };
    const cancelled = { value: false };
    // 1000 partes de 4 KB = 4 MB oferecidos; o leitor não pode puxar todas.
    const request = chunked(
      Array.from({ length: 1000 }, () => part),
      pulled,
      cancelled,
    );

    expect((await readJsonBody(request)).ok).toBe(false);
    expect(pulled.count).toBeLessThan(20);
    expect(cancelled.value).toBe(true);
  });

  it("o teto é em bytes, não em caracteres (UTF-8 multibyte)", async () => {
    // 9000 caracteres de 2 bytes = 18000 bytes > 16384, mas só 9000 "caracteres".
    const body = JSON.stringify({ t: "é".repeat(9000) });
    const pulled = { count: 0 };
    expect((await readJsonBody(chunked([body], pulled))).ok).toBe(false);
  });

  it("aceita corpo exatamente no teto", async () => {
    const filler = "a".repeat(MAX_BODY_BYTES - '{"t":""}'.length);
    const result = await readJsonBody(
      new Request("http://localhost/x", { method: "POST", body: `{"t":"${filler}"}` }),
    );
    expect(result.ok).toBe(true);
  });
});

describe("methodNotAllowed", () => {
  it("405 com Allow, corpo de erro estável e Cache-Control privado", async () => {
    const { PUT } = methodNotAllowed("POST");
    const response = PUT();

    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("POST");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ error: { code: "method_not_allowed" } });
  });
});
