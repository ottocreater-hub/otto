import { dirtyJpeg, dirtyPng, join, SECRET } from "@otto/shared/test-support/images";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { uploadImage } from "./images-backend";

type Upload = (path: string, body: Blob, options: object) => Promise<{ error: null }>;
const upload = vi.fn<Upload>(async () => ({ error: null }));

vi.mock("@/lib/cards/client", () => ({
  getCardsClient: () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: "uid" } } } }) },
    storage: { from: () => ({ upload }) },
  }),
}));

const send = (bytes: Uint8Array<ArrayBuffer>, type: string) =>
  uploadImage("card", new File([bytes], "foto", { type }), new AbortController().signal);

const sent = async () => {
  const [path, body, options] = upload.mock.calls[0]!;
  return { path, body, options, text: Buffer.from(await body.arrayBuffer()).toString("latin1") };
};

describe("uploadImage", () => {
  beforeEach(() => upload.mockClear());

  it("envia a foto sem local nem autor, com o tamanho do arquivo limpo", async () => {
    const dirty = dirtyJpeg();
    const outcome = await send(dirty, "image/jpeg");
    const { body, text } = await sent();
    expect(text).not.toContain(SECRET);
    expect(body.size).toBeLessThan(dirty.length);
    expect(outcome).toMatchObject({
      ok: true,
      image: { mime_type: "image/jpeg", size_bytes: body.size },
    });
  });

  it("nome e tipo seguem o conteúdo, não o que o aparelho declarou", async () => {
    await send(dirtyPng(), "image/jpeg");
    const { path, body, options } = await sent();
    expect(path).toMatch(/^uid\/card\/\d{15}-[0-9a-f]{8}\.png$/);
    expect(body.type).toBe("image/png");
    expect(options).toEqual({ contentType: "image/png", upsert: false });
  });

  it("arquivo que não dá para ler não sobe e não é oferecido de novo", async () => {
    for (const bytes of [dirtyJpeg().subarray(0, 200), join([1, 2, 3])]) {
      expect(await send(bytes.slice(), "image/jpeg")).toEqual({
        ok: false,
        failure: { key: "errInvalid", retryable: false },
      });
    }
    expect(upload).not.toHaveBeenCalled();
  });
});
