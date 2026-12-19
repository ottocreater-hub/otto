import { describe, expect, it } from "vitest";

import {
  EVIDENCE_LIMITS,
  SKIPPED_CHECKS_WEEK_1,
  SKIPPED_REASON_NOT_AVAILABLE,
  initialLoadEvidenceSchema,
  scanSummarySchema,
} from "./evidence";

const base = {
  final_url: "https://example.test/",
  http_status: 200,
  redirect_chain: [],
  timing_ms: { domcontentloaded: 120, load: 300 },
  page_title: "Home",
  console: [],
  page_errors: [],
  failed_requests: [],
  error_responses: [],
  truncated: { console: false, page_errors: false, failed_requests: false, error_responses: false },
  artifact_ids: [],
  blocked_by_policy: false,
  inconclusive_reason: null,
};

describe("contrato de evidência", () => {
  it("aceita a evidência mínima", () => {
    expect(initialLoadEvidenceSchema.safeParse(base).success).toBe(true);
  });

  it("aceita uma evidência cheia", () => {
    const full = {
      ...base,
      http_status: 500,
      redirect_chain: [{ status: 301, url: "https://example.test/a" }],
      console: [
        { level: "error", text: "boom", source_url: null, line: 3, column: null, at_ms: 10 },
      ],
      page_errors: [{ name: "TypeError", message: "x is undefined", at_ms: 11 }],
      failed_requests: [
        {
          method: "GET",
          url: "https://example.test/x.js",
          resource_type: "script",
          failure: "net::ERR_FAILED",
          blocked_by_policy: true,
          at_ms: 12,
        },
      ],
      error_responses: [
        {
          method: "GET",
          url: "https://example.test/y",
          resource_type: null,
          status: 404,
          at_ms: 13,
        },
      ],
      artifact_ids: ["8c1f6e0a-5b1d-4d6e-9a53-6a3d8a5f0c11"],
    };
    expect(initialLoadEvidenceSchema.safeParse(full).success).toBe(true);
  });

  it("rejeita listas acima do teto e texto longo demais", () => {
    const tooMany = Array.from({ length: EVIDENCE_LIMITS.console + 1 }, () => ({
      level: "error",
      text: "x",
      source_url: null,
      line: null,
      column: null,
      at_ms: 0,
    }));
    expect(initialLoadEvidenceSchema.safeParse({ ...base, console: tooMany }).success).toBe(false);
    const longText = [
      {
        level: "error",
        text: "x".repeat(EVIDENCE_LIMITS.consoleText + 1),
        source_url: null,
        line: null,
        column: null,
        at_ms: 0,
      },
    ];
    expect(initialLoadEvidenceSchema.safeParse({ ...base, console: longText }).success).toBe(false);
  });

  it("rejeita error_responses com status abaixo de 400", () => {
    const bad = [
      { method: "GET", url: "https://example.test/", resource_type: null, status: 200, at_ms: 1 },
    ];
    expect(initialLoadEvidenceSchema.safeParse({ ...base, error_responses: bad }).success).toBe(
      false,
    );
  });

  it("resumo da semana 1 passa no schema", () => {
    const summary = {
      checks_run: 1,
      checks_skipped: SKIPPED_CHECKS_WEEK_1.map((check) => ({
        check,
        reason: SKIPPED_REASON_NOT_AVAILABLE,
      })),
      viewports: ["desktop"],
      duration_ms: 4200,
      blocked_requests: 0,
    };
    expect(scanSummarySchema.safeParse(summary).success).toBe(true);
  });
});
