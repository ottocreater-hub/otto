import { describe, expect, it, vi } from "vitest";

const release = vi.hoisted(() => ({ version: "0.5.0", files: ["windows"] }));
const connection = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection,
}));
vi.mock("@/lib/landing/github", () => ({ getLatestRelease: async () => release }));

import { GET } from "./route";

describe("GET /desktop/latest", () => {
  it("responde a última versão, sem cache, pedido a pedido", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual(release);
    // Sem `connection()` a rota seria gerada no build e a resposta ficaria parada.
    expect(connection).toHaveBeenCalled();
  });
});
