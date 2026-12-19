import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  IMAGE_BUCKET,
  IMAGE_EXTENSIONS,
  IMAGE_LIMITS,
  IMAGE_MIME_TYPES,
  IMAGE_URL_TTL_S,
} from "./creators";

// Lê o SQL da migração (como o `creators.test.ts` confere os enums): se um lado mudar, o teste avisa.
const sql = readFileSync(
  resolve(__dirname, "../../../supabase/migrations/20261217000100_creators_card_images.sql"),
  "utf8",
);

describe("imagens dos cartões: constantes do plano", () => {
  it("números do plano", () => {
    expect(IMAGE_LIMITS).toEqual({
      perCard: 10,
      maxBytes: 10 * 1024 * 1024,
      userQuotaBytes: 500 * 1024 * 1024,
      perHour: 200,
      nameMax: 120,
      thumbWidth: 480,
      thumbMaxBytes: 1024 * 1024,
      maxPixels: 50_000_000,
      pendingTtlMinutes: 15,
    });
    expect(IMAGE_URL_TTL_S).toBe(600);
    expect(IMAGE_BUCKET).toBe("card-images");
  });

  it("só jpeg, png, webp e gif; extensão por tipo", () => {
    expect([...IMAGE_MIME_TYPES]).toEqual(["image/jpeg", "image/png", "image/webp", "image/gif"]);
    expect(IMAGE_EXTENSIONS).toEqual({
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "image/gif": "gif",
    });
  });
});

describe("imagens dos cartões: espelho da migração", () => {
  it("tamanho, teto por usuário, ritmo, miniatura e reserva velha batem com o SQL", () => {
    expect(sql).toContain(`between 1 and ${IMAGE_LIMITS.maxBytes}`);
    expect(sql).toContain(`file_size_limit`);
    expect(sql).toContain(`'card-images', 'card-images', false, ${IMAGE_LIMITS.maxBytes}`);
    expect(sql.split(String(IMAGE_LIMITS.userQuotaBytes)).length - 1).toBeGreaterThanOrEqual(3);
    expect(sql).toContain(`>= ${IMAGE_LIMITS.perCard} then`);
    expect(sql).toContain(`>= ${IMAGE_LIMITS.perHour}`);
    expect(sql).toContain(`between 1 and ${IMAGE_LIMITS.thumbMaxBytes}`);
    expect(sql).toContain(`between 1 and ${IMAGE_LIMITS.nameMax}`);
    expect(sql).toContain(`left(v_name, ${IMAGE_LIMITS.nameMax})`);
    expect(sql).toContain(`interval '${IMAGE_LIMITS.pendingTtlMinutes} minutes'`);
  });

  it("os tipos do check e do bucket são os da lista", () => {
    for (const mime of IMAGE_MIME_TYPES) {
      expect(sql.split(`'${mime}'`).length - 1).toBeGreaterThanOrEqual(3);
    }
    for (const [mime, ext] of Object.entries(IMAGE_EXTENSIONS)) {
      expect(sql).toContain(`when '${mime}' then '${ext}'`);
    }
    expect(sql).not.toMatch(/svg|heic|tiff|bmp/i);
  });
});
