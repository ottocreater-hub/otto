import { describe, expect, it } from "vitest";
import { WHATS_NEW } from "./entries";
import { advancesSeen, formatEntryDate, isEntryId, pendingEntry, readSeen } from "./rules";

const first = WHATS_NEW[0];
const latest = WHATS_NEW[1];
const before = "2026-12-01T00:00:00Z";

describe("o que já foi visto", () => {
  it("valor estranho conta como nunca visto", () => {
    expect(readSeen({ whats_new_seen: latest.id })).toBe(latest.id);
    for (const metadata of [null, undefined, {}, { whats_new_seen: 1 }, { whats_new_seen: "x" }]) {
      expect(readSeen(metadata)).toBeNull();
    }
    expect(isEntryId("__proto__")).toBe(false);
  });

  it("só avança", () => {
    expect(advancesSeen(latest.id, null)).toBe(true);
    expect(advancesSeen(latest.id, first.id)).toBe(true);
    expect(advancesSeen(first.id, latest.id)).toBe(false);
    expect(advancesSeen(latest.id, latest.id)).toBe(false);
  });
});

describe("card de novidades", () => {
  it("conta antiga vê a mais recente; quem já viu, não", () => {
    expect(pendingEntry(null, before)).toBe(latest.id);
    expect(pendingEntry(first.id, before)).toBe(latest.id);
    expect(pendingEntry(latest.id, before)).toBeNull();
  });

  it("conta criada depois da publicação não vê", () => {
    expect(pendingEntry(null, "2027-01-01T21:12:59Z")).toBe(latest.id);
    expect(pendingEntry(null, "2027-01-01T21:13:00Z")).toBeNull();
    expect(pendingEntry(null, "2027-02-01T00:00:00Z")).toBeNull();
    expect(pendingEntry(null, undefined)).toBeNull();
    expect(pendingEntry(null, "x")).toBeNull();
  });

  it("a data é a de Brasília nos 3 idiomas", () => {
    // 01:00 UTC do dia 29 ainda é dia 28 em Brasília.
    expect(formatEntryDate("2026-12-29T01:00:00Z", "pt-BR")).toBe("28 de dezembro de 2026");
    expect(formatEntryDate(first.date, "en")).toBe("December 28, 2026");
    expect(formatEntryDate(first.date, "es")).toBe("28 de diciembre de 2026");
  });
});
