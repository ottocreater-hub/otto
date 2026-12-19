import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeClient, ok, type FakeClientOptions } from "../../../tests/helpers/fake-client";
import { ARTIFACT_BUCKET, SIGNED_URL_TTL_SECONDS, handleArtifactUrl } from "./artifacts";

const ARTIFACT_ID = "7a1f5f0e-3a8a-4c1e-9f0b-6a7c2d9e4b03";
const PATH =
  "11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222/screenshot.png";
const request = new Request("http://localhost/api/artifacts/x/url");

function deps(options: FakeClientOptions = {}) {
  const fake = createFakeClient(options);
  return { fake, deps: { createClient: async () => fake.client } };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("GET /api/artifacts/[id]/url", () => {
  it("sem sessão: 401 e nada de storage", async () => {
    const { deps: d, fake } = deps({ user: null });
    expect((await handleArtifactUrl(request, d, ARTIFACT_ID)).status).toBe(401);
    expect(fake.createSignedUrl).not.toHaveBeenCalled();
  });

  it("id que não é uuid: 404 sem consultar", async () => {
    const { deps: d, fake } = deps();
    expect((await handleArtifactUrl(request, d, "nope")).status).toBe(404);
    expect(fake.from).not.toHaveBeenCalled();
  });

  it("artefato de outro usuário (RLS não devolve a linha): 404 e nenhuma URL assinada", async () => {
    const { deps: d, fake } = deps({
      user: { id: "user-b" },
      tables: { scan_artifacts: ok(null) },
    });
    const response = await handleArtifactUrl(request, d, ARTIFACT_ID);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: { code: "not_found" } });
    expect(fake.createSignedUrl).not.toHaveBeenCalled();
  });

  it("artefato próprio: assina por 300 s no bucket privado e não devolve o storage_path", async () => {
    const { deps: d, fake } = deps({
      tables: { scan_artifacts: ok({ storage_path: PATH, content_type: "image/png" }) },
    });
    const response = await handleArtifactUrl(request, d, ARTIFACT_ID);
    const text = await response.text();

    expect(response.status).toBe(200);
    expect(fake.storageFrom).toHaveBeenCalledWith(ARTIFACT_BUCKET);
    expect(fake.createSignedUrl).toHaveBeenCalledWith(PATH, 300);
    expect(SIGNED_URL_TTL_SECONDS).toBe(300);
    expect(JSON.parse(text)).toEqual({
      url: "http://signed.test/x?token=abc",
      content_type: "image/png",
      expires_in: 300,
    });
    expect(text).not.toContain(PATH);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("arquivo ausente no storage: 404 e a URL assinada não vai para o log", async () => {
    const { deps: d } = deps({
      tables: { scan_artifacts: ok({ storage_path: PATH, content_type: "image/png" }) },
      signedUrl: { data: null, error: { message: "Object not found" } },
    });
    const response = await handleArtifactUrl(request, d, ARTIFACT_ID);

    expect(response.status).toBe(404);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(PATH);
  });
});
