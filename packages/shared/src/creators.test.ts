import { describe, expect, it } from "vitest";
import { Constants } from "./db.types";
import {
  API_TOKEN_PATTERN,
  CARD_INPUT_KEYS,
  CARD_LIMITS,
  MAX_CARDS_PER_BATCH,
  PLATFORMS,
  STATUSES,
  isApiToken,
  isIsoDate,
} from "./creators";

describe("creators: espelho do banco", () => {
  it("PLATFORMS e STATUSES têm os mesmos valores e a mesma ordem dos enums gerados", () => {
    expect([...PLATFORMS]).toEqual([...Constants.public.Enums.card_platform]);
    expect([...STATUSES]).toEqual([...Constants.public.Enums.card_status]);
  });

  it("limites do plano", () => {
    expect(CARD_LIMITS).toEqual({
      title: 200,
      hook: 500,
      script: 20_000,
      caption: 5_000,
      notes: 10_000,
    });
    expect(MAX_CARDS_PER_BATCH).toBe(50);
  });

  it("CARD_INPUT_KEYS inclui as duas datas (publicar e gravar)", () => {
    expect(CARD_INPUT_KEYS).toContain("scheduled_date");
    expect(CARD_INPUT_KEYS).toContain("record_date");
  });

  it("CARD_INPUT_KEYS não inclui user_id, source nem id", () => {
    expect(CARD_INPUT_KEYS).not.toContain("user_id");
    expect(CARD_INPUT_KEYS).not.toContain("source");
    expect(CARD_INPUT_KEYS).not.toContain("id");
  });
});

describe("token pessoal", () => {
  const ok = `dino_${"a1".repeat(32)}`;
  it("aceita dino_ + 64 hex minúsculo", () => {
    expect(isApiToken(ok)).toBe(true);
    expect(API_TOKEN_PATTERN.test(ok)).toBe(true);
  });
  it.each([
    ["vazio", ""],
    ["sem prefixo", "a1".repeat(32)],
    ["curto", `dino_${"a".repeat(63)}`],
    ["longo", `dino_${"a".repeat(65)}`],
    ["maiúsculo", `dino_${"A".repeat(64)}`],
    ["quebra de linha", `${ok}\n`],
    ["espaço", ` ${ok}`],
  ])("recusa %s", (_n, v) => {
    expect(isApiToken(v)).toBe(false);
  });
  it("recusa não-string", () => {
    expect(isApiToken(undefined)).toBe(false);
    expect(isApiToken(42)).toBe(false);
  });
});

describe("isIsoDate", () => {
  it("aceita datas reais, inclusive 29/02 de ano bissexto", () => {
    expect(isIsoDate("2027-01-11")).toBe(true);
    expect(isIsoDate("2028-02-29")).toBe(true);
  });
  it.each([
    "2027-02-30",
    "2027-13-01",
    "2027-1-1",
    "2027-01-11T00:00:00Z",
    "",
    "27-01-11",
    "2027-02-29",
  ])("recusa %s", (v) => {
    expect(isIsoDate(v)).toBe(false);
  });
  it("recusa não-string", () => {
    expect(isIsoDate(null)).toBe(false);
  });
});
