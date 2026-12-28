import {
  cleanSamples,
  dirtyGif,
  dirtyJpeg,
  dirtyPng,
  dirtyWebp,
  join,
  pngChunk,
  pngChunks,
  SECRET,
} from "@dino/shared/test-support/images";
import { describe, expect, it, vi } from "vitest";
import { classifyRpcError } from "./errors";
import {
  cleanFileName,
  handleAddCardImage,
  matchesImageSignature,
  type McpImageDeps,
} from "./images";

const TOKEN = `dino_${"ab12".repeat(16)}`;
const ID = "11111111-2222-4333-8444-555555555555";
const RES_ID = "99999999-2222-4333-8444-555555555555";
const SECRET_PATH = "uuid-user/uuid-card/001797474803650-1f8922dc.png";

const { png: PNG, jpeg: JPG, gif: GIF, webp: WEBP } = cleanSamples();

/** PNG válido com exatamente `size` bytes: o enchimento vai num bloco de imagem, que a limpeza mantém. */
function pngOfSize(size: number) {
  const head = PNG.subarray(0, PNG.length - 12);
  const end = PNG.subarray(PNG.length - 12);
  return join(head, pngChunk("IDAT", new Uint8Array(size - PNG.length - 12)), end);
}

type Step = { data?: unknown; error?: { code?: string; message?: string } | null };

function setup(opts: { reserve?: Step; confirm?: Step; uploadOk?: boolean } = {}) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const uploads: { path: string; size: number; mime: string }[] = [];
  const stored: Uint8Array[] = [];
  const order: string[] = [];
  const deps: McpImageDeps = {
    rpc: async (fn, args) => {
      calls.push({ fn, args });
      order.push(fn);
      const step = fn === "mcp_reserve_card_image" ? (opts.reserve ?? {}) : (opts.confirm ?? {});
      if (step.error) return { data: null, error: step.error };
      if (fn === "mcp_reserve_card_image")
        return {
          data: step.data ?? { id: RES_ID, path: SECRET_PATH, expires_in_s: 300 },
          error: null,
        };
      return {
        data: step.data ?? {
          name: "foto.png",
          mime_type: "image/png",
          size_bytes: PNG.length,
          is_cover: true,
        },
        error: null,
      };
    },
    upload: async (path, bytes, mime) => {
      order.push("upload");
      uploads.push({ path, size: bytes.byteLength, mime });
      stored.push(bytes);
      return opts.uploadOk ?? true;
    },
  };
  return { deps, calls, uploads, stored, order };
}

function req(
  body: Uint8Array | null,
  headers: Record<string, string | null> = {},
  token: string | null = TOKEN,
) {
  const h = new Headers();
  if (token) h.set("authorization", `Bearer ${token}`);
  const base: Record<string, string | null> = {
    "content-type": "image/png",
    "content-length": body ? String(body.byteLength) : null,
    ...headers,
  };
  for (const [k, v] of Object.entries(base)) if (v !== null) h.set(k, v);
  return new Request(`http://localhost:3000/api/mcp/cards/${ID}/images`, {
    method: "POST",
    headers: h,
    body: body ? (body as BodyInit) : undefined,
  });
}

const errCode = async (res: Response) =>
  ((await res.json()) as { error: { code: string } }).error.code;

describe("matchesImageSignature", () => {
  it("confere os bytes de cada tipo", () => {
    expect(matchesImageSignature(PNG, "image/png")).toBe(true);
    expect(matchesImageSignature(JPG, "image/jpeg")).toBe(true);
    expect(matchesImageSignature(GIF, "image/gif")).toBe(true);
    expect(matchesImageSignature(new TextEncoder().encode("GIF87a"), "image/gif")).toBe(true);
    expect(matchesImageSignature(WEBP, "image/webp")).toBe(true);
  });
  it("recusa tipo trocado, arquivo curto e texto", () => {
    expect(matchesImageSignature(PNG, "image/jpeg")).toBe(false);
    expect(matchesImageSignature(JPG, "image/png")).toBe(false);
    expect(matchesImageSignature(new TextEncoder().encode("GIF88a"), "image/gif")).toBe(false);
    expect(matchesImageSignature(new TextEncoder().encode("RIFF....WAVE"), "image/webp")).toBe(
      false,
    );
    expect(matchesImageSignature(new Uint8Array([0xff, 0xd8]), "image/jpeg")).toBe(false);
    expect(
      matchesImageSignature(
        new TextEncoder().encode("-----BEGIN OPENSSH PRIVATE KEY-----"),
        "image/png",
      ),
    ).toBe(false);
  });
});

describe("cleanFileName", () => {
  it("decodifica, tira pasta, controles e corta em 120", () => {
    expect(cleanFileName("capa%20final.png")).toBe("capa final.png");
    expect(cleanFileName(encodeURIComponent("../../etc/passwd"))).toBe("passwd");
    expect(cleanFileName(encodeURIComponent("C:\\Users\\x\\segredo.png"))).toBe("segredo.png");
    expect(cleanFileName("a%00b%0Ac%0D%1Bd.png")).toBe("abcd.png");
    expect(cleanFileName(encodeURIComponent("x\u202Egnp.exe"))).toBe("xgnp.exe");
    expect(cleanFileName("n".repeat(300))).toHaveLength(120);
    expect(Array.from(cleanFileName(encodeURIComponent("é".repeat(200)))!)).toHaveLength(120);
  });
  it("percent malformado vira 'image'; vazio vira null; sem cabeçalho vira null", () => {
    expect(cleanFileName("%E0%A4%A")).toBe("image");
    expect(cleanFileName("%")).toBe("image");
    expect(cleanFileName("   ")).toBe(null);
    expect(cleanFileName("%2F")).toBe(null);
    expect(cleanFileName(null)).toBe(null);
  });
});

describe("handleAddCardImage", () => {
  it("sem Bearer válido: 401 sem tocar no banco nem no Storage", async () => {
    const { deps, calls, uploads } = setup();
    for (const token of [null, "dino_curto"]) {
      const res = await handleAddCardImage(req(PNG, {}, token), deps, ID);
      expect(res.status).toBe(401);
    }
    expect(calls).toHaveLength(0);
    expect(uploads).toHaveLength(0);
  });

  it("id que não é uuid: 404", async () => {
    const { deps, calls } = setup();
    const res = await handleAddCardImage(req(PNG), deps, "nao-e-uuid");
    expect(res.status).toBe(404);
    expect(calls).toHaveLength(0);
  });

  it("caminho feliz: reserva, sobe, confirma; responde só name, mime_type, size_bytes, is_cover", async () => {
    const { deps, calls, uploads, order } = setup();
    const res = await handleAddCardImage(
      req(PNG, { "x-dino-file-name": "foto%20um.png" }),
      deps,
      ID,
    );
    expect(res.status).toBe(200);
    expect(order).toEqual(["mcp_reserve_card_image", "upload", "mcp_confirm_card_image"]);
    expect(calls[0]?.args).toEqual({
      p_token: TOKEN,
      p_card_id: ID,
      p_mime: "image/png",
      p_size: PNG.length,
      p_name: "foto um.png",
    });
    expect(calls[1]?.args).toEqual({ p_token: TOKEN, p_id: RES_ID });
    expect(uploads).toEqual([{ path: SECRET_PATH, size: PNG.length, mime: "image/png" }]);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({
      image: { name: "foto.png", mime_type: "image/png", size_bytes: PNG.length, is_cover: true },
    });
    expect(text).not.toContain("uuid-user");
    expect(text).not.toContain(RES_ID);
    expect(text).not.toContain(TOKEN);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("Content-Type com parâmetro e maiúsculas é aceito", async () => {
    const { deps } = setup();
    const res = await handleAddCardImage(
      req(JPG, { "content-type": "Image/JPEG; charset=binary" }),
      deps,
      ID,
    );
    expect(res.status).toBe(200);
  });

  it("tipo fora da lista (svg, texto, sem tipo): 400 unsupported_type", async () => {
    const { deps, calls } = setup();
    for (const ct of [
      "image/svg+xml",
      "text/plain",
      "application/octet-stream",
      "image/heic",
      "",
    ]) {
      const res = await handleAddCardImage(req(PNG, { "content-type": ct }), deps, ID);
      expect(res.status).toBe(400);
      expect(await errCode(res)).toBe("unsupported_type");
    }
    expect(calls).toHaveLength(0);
  });

  it("sem Content-Length: 411 length_required; inválido também", async () => {
    const { deps, calls } = setup();
    for (const cl of [null, "abc", "-5", "1e3", "12345678901234"]) {
      const res = await handleAddCardImage(req(PNG, { "content-length": cl }), deps, ID);
      expect(res.status).toBe(411);
      expect(await errCode(res)).toBe("length_required");
    }
    expect(calls).toHaveLength(0);
  });

  it("acima de 10 MB pelo Content-Length: 413 sem ler o corpo", async () => {
    const { deps, calls } = setup();
    const pulled = vi.fn();
    const body = new ReadableStream<Uint8Array>(
      {
        pull() {
          pulled();
        },
      },
      { highWaterMark: 0 },
    );
    const request = new Request(`http://localhost:3000/api/mcp/cards/${ID}/images`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${TOKEN}`,
        "content-type": "image/png",
        "content-length": String(10_485_761),
      },
      body,
      // @ts-expect-error duplex é exigido pelo Node para corpo em stream
      duplex: "half",
    });
    const res = await handleAddCardImage(request, deps, ID);
    expect(res.status).toBe(413);
    expect(await errCode(res)).toBe("too_large");
    expect(pulled).not.toHaveBeenCalled();
    expect(calls).toHaveLength(0);
  });

  it("exatamente 10 MB passa da checagem de tamanho; Content-Length 0 é invalid_image", async () => {
    const { deps, uploads } = setup();
    const big = pngOfSize(10_485_760);
    const ok = await handleAddCardImage(req(big), deps, ID);
    expect(ok.status).toBe(200);
    expect(uploads[0]?.size).toBe(10_485_760);
    const zero = await handleAddCardImage(req(PNG, { "content-length": "0" }), deps, ID);
    expect(zero.status).toBe(400);
    expect(await errCode(zero)).toBe("invalid_image");
  });

  it("corpo com tamanho diferente do declarado (menor ou maior): 400 invalid_image, nada reservado", async () => {
    const { deps, calls } = setup();
    for (const cl of [String(PNG.length + 5), String(PNG.length - 2)]) {
      const res = await handleAddCardImage(req(PNG, { "content-length": cl }), deps, ID);
      expect(res.status).toBe(400);
      expect(await errCode(res)).toBe("invalid_image");
    }
    expect(calls).toHaveLength(0);
  });

  it("bytes que não batem com o Content-Type: 400 invalid_image, nada reservado nem enviado", async () => {
    const { deps, calls, uploads } = setup();
    const res = await handleAddCardImage(req(PNG, { "content-type": "image/jpeg" }), deps, ID);
    expect(res.status).toBe(400);
    expect(await errCode(res)).toBe("invalid_image");
    const text = new TextEncoder().encode("-----BEGIN OPENSSH PRIVATE KEY-----\nxxxx");
    const res2 = await handleAddCardImage(req(text), deps, ID);
    expect(await errCode(res2)).toBe("invalid_image");
    expect(calls).toHaveLength(0);
    expect(uploads).toHaveLength(0);
  });

  it.each([
    ["image/jpeg", dirtyJpeg()],
    ["image/png", dirtyPng()],
    ["image/gif", dirtyGif()],
    ["image/webp", dirtyWebp()],
  ])("%s: guarda sem local nem autor e reserva o tamanho do arquivo limpo", async (mime, dirty) => {
    const { deps, calls, uploads, stored } = setup();
    const res = await handleAddCardImage(req(dirty, { "content-type": mime }), deps, ID);
    expect(res.status).toBe(200);
    expect(Buffer.from(stored[0]!).toString("latin1")).not.toContain(SECRET);
    expect(stored[0]!.byteLength).toBeLessThan(dirty.byteLength);
    expect(calls[0]?.args.p_size).toBe(stored[0]!.byteLength);
    expect(uploads[0]?.mime).toBe(mime);
  });

  it("arquivo cortado ou malformado: 400 invalid_image, nada reservado nem guardado", async () => {
    const cases: [string, Uint8Array][] = [
      ["image/jpeg", dirtyJpeg().subarray(0, 200)],
      ["image/png", dirtyPng().subarray(0, 100)],
      ["image/png", join(PNG.subarray(0, 8), pngChunks(PNG)[1]!.all)],
      ["image/gif", GIF.subarray(0, GIF.length - 1)],
      ["image/webp", dirtyWebp().subarray(0, 60)],
    ];
    for (const [mime, bytes] of cases) {
      const { deps, calls, uploads } = setup();
      const res = await handleAddCardImage(req(bytes, { "content-type": mime }), deps, ID);
      expect(res.status).toBe(400);
      expect(await errCode(res)).toBe("invalid_image");
      expect(calls).toHaveLength(0);
      expect(uploads).toHaveLength(0);
    }
  });

  it("nome com % malformado não vira erro 500: usa 'image'", async () => {
    const { deps, calls } = setup();
    const res = await handleAddCardImage(req(PNG, { "x-dino-file-name": "%E0%A4%A" }), deps, ID);
    expect(res.status).toBe(200);
    expect(calls[0]?.args.p_name).toBe("image");
  });

  it("erros da reserva viram códigos estáveis", async () => {
    const cases: [{ code: string; message: string }, number, string][] = [
      [{ code: "P0002", message: "card_not_found" }, 404, "card_not_found"],
      [{ code: "P0001", message: "rate_limited" }, 429, "rate_limited"],
      [{ code: "P0001", message: "image_limit_reached" }, 409, "image_limit_reached"],
      [{ code: "P0001", message: "storage_quota_reached" }, 409, "storage_quota_reached"],
      [{ code: "22023", message: "invalid_image" }, 400, "invalid_image"],
      [{ code: "28000", message: "invalid_token" }, 401, "invalid_token"],
    ];
    for (const [error, status, code] of cases) {
      const { deps, uploads } = setup({ reserve: { error } });
      const res = await handleAddCardImage(req(PNG), deps, ID);
      expect(res.status).toBe(status);
      expect(await errCode(res)).toBe(code);
      expect(uploads).toHaveLength(0);
    }
  });

  it("Storage recusou: 503 e não confirma", async () => {
    const { deps, order } = setup({ uploadOk: false });
    const res = await handleAddCardImage(req(PNG), deps, ID);
    expect(res.status).toBe(503);
    expect(await errCode(res)).toBe("unavailable");
    expect(order).toEqual(["mcp_reserve_card_image", "upload"]);
  });

  it("confirmação sem arquivo (upload_missing): 503, nunca 'card_not_found'", async () => {
    const { deps } = setup({ confirm: { error: { code: "P0002", message: "upload_missing" } } });
    const res = await handleAddCardImage(req(PNG), deps, ID);
    expect(res.status).toBe(503);
    expect(classifyRpcError({ code: "P0002", message: "upload_not_found" })).toBe("unavailable");
    expect(classifyRpcError({ code: "P0002", message: "card_not_found" })).toBe("card_not_found");
  });

  it("não loga nome, caminho nem token", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const { deps } = setup();
    await handleAddCardImage(req(PNG, { "x-dino-file-name": "segredo-pessoal.png" }), deps, ID);
    await handleAddCardImage(req(PNG, { "content-type": "image/jpeg" }), deps, ID);
    const logged = [...info.mock.calls, ...err.mock.calls].flat().join(" ");
    expect(logged).toContain("mcp-api");
    for (const secret of ["segredo-pessoal", "uuid-user", TOKEN, RES_ID])
      expect(logged).not.toContain(secret);
    info.mockRestore();
    err.mockRestore();
  });
});
