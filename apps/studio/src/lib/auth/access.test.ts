import { describe, expect, it } from "vitest";
import { parseAccountAccess } from "./access";

describe("parseAccountAccess", () => {
  it("lê o contrato do banco", () => {
    expect(
      parseAccountAccess({
        has_password: false,
        claude_connected: true,
        reset: { at: "2026-12-28T12:00:00+00:00", provider: "google", claude: true },
      }),
    ).toEqual({
      hasPassword: false,
      claudeConnected: true,
      reset: { provider: "google", claude: true },
    });
  });

  it("sem junção, sem aviso; marca desconhecida também não", () => {
    const base = { has_password: true, claude_connected: false };
    expect(parseAccountAccess({ ...base, reset: null })?.reset).toBeNull();
    expect(parseAccountAccess({ ...base, reset: { provider: "github" } })?.reset).toBeNull();
  });

  it.each([null, undefined, {}, "x"])("%j vira null", (value) => {
    expect(parseAccountAccess(value)).toBeNull();
  });
});
