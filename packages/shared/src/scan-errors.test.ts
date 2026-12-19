import { describe, expect, it } from "vitest";
import {
  isScanErrorCode,
  SCAN_ERROR_CODES,
  SCAN_ERROR_MESSAGES,
  scanErrorMessage,
} from "./scan-errors";

describe("scan-errors", () => {
  it("todo código tem um texto não vazio e distinto", () => {
    const texts = SCAN_ERROR_CODES.map((c) => SCAN_ERROR_MESSAGES[c]);
    expect(texts.every((t) => t.length > 0)).toBe(true);
    expect(new Set(texts).size).toBe(SCAN_ERROR_CODES.length);
  });

  it("textos oficiais de worker_lost e internal_error", () => {
    expect(scanErrorMessage("worker_lost")).toBe(
      "Dino's test stopped unexpectedly before it could finish.",
    );
    expect(scanErrorMessage("internal_error")).toBe(
      "Something went wrong on Dino's side while running this test.",
    );
  });

  it("código ausente ou desconhecido cai em internal_error", () => {
    expect(scanErrorMessage(null)).toBe(SCAN_ERROR_MESSAGES.internal_error);
    expect(scanErrorMessage(undefined)).toBe(SCAN_ERROR_MESSAGES.internal_error);
    expect(scanErrorMessage("boom")).toBe(SCAN_ERROR_MESSAGES.internal_error);
    expect(scanErrorMessage("__proto__")).toBe(SCAN_ERROR_MESSAGES.internal_error);
  });

  it("isScanErrorCode só aceita os códigos estáveis", () => {
    expect(isScanErrorCode("timeout")).toBe(true);
    expect(isScanErrorCode("toString")).toBe(false);
    expect(isScanErrorCode(1)).toBe(false);
  });
});
