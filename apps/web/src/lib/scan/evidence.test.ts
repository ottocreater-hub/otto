import { describe, expect, it } from "vitest";
import { initialLoadEvidenceSchema, scanSummarySchema } from "@dino/shared/evidence";
import { parseInitialLoadEvidence, parseScanSummary } from "./evidence";

const valid = initialLoadEvidenceSchema.parse({
  final_url: "https://myapp.com/",
  http_status: 200,
  redirect_chain: [{ status: 301, url: "http://myapp.com/" }],
  timing_ms: { domcontentloaded: 120, load: 480 },
  page_title: "My app",
  console: [{ level: "error", text: "Boom", source_url: null, line: 1, column: 2, at_ms: 300 }],
  page_errors: [{ name: "TypeError", message: "x is undefined", at_ms: 310 }],
  failed_requests: [
    {
      method: "GET",
      url: "https://cdn.example.test/a.js",
      resource_type: "script",
      failure: "net::ERR_CONNECTION_RESET",
      blocked_by_policy: false,
      at_ms: 200,
    },
  ],
  error_responses: [
    {
      method: "POST",
      url: "https://myapp.com/api",
      resource_type: "fetch",
      status: 500,
      at_ms: 100,
    },
  ],
  truncated: { console: false, page_errors: false, failed_requests: true, error_responses: false },
  artifact_ids: [],
  blocked_by_policy: false,
  inconclusive_reason: null,
});

describe("parseInitialLoadEvidence", () => {
  it("lê o contrato do shared e junta a rede em ordem de at_ms", () => {
    const ev = parseInitialLoadEvidence(valid as never);
    expect(ev.httpStatus).toBe(200);
    expect(ev.loadMs).toBe(480);
    expect(ev.redirectChain).toEqual([{ status: 301, url: "http://myapp.com/" }]);
    expect(ev.console).toHaveLength(1);
    expect(ev.pageErrors[0]?.name).toBe("TypeError");
    expect(ev.network.map((n) => n.atMs)).toEqual([100, 200]);
    expect(ev.network[0]?.status).toBe(500);
    expect(ev.network[1]?.failure).toBe("net::ERR_CONNECTION_RESET");
    expect(ev.truncated.network).toBe(true);
  });

  it("jsonb fora do contrato vira evidência vazia, sem inventar valor", () => {
    for (const bad of [null, undefined, {}, "x", [], { final_url: 3 }]) {
      const ev = parseInitialLoadEvidence(bad as never);
      expect(ev.httpStatus).toBeNull();
      expect(ev.console).toEqual([]);
      expect(ev.network).toEqual([]);
    }
  });
});

describe("parseScanSummary", () => {
  it("lê o contrato do shared", () => {
    const summary = scanSummarySchema.parse({
      checks_run: 1,
      checks_skipped: [{ check: "Forms", reason: "Not available yet" }],
      viewports: ["desktop"],
      duration_ms: 1500,
      blocked_requests: 0,
    });
    expect(parseScanSummary(summary as never)).toEqual({
      checksRun: 1,
      checksSkipped: [{ name: "Forms", reason: "Not available yet" }],
      viewports: ["desktop"],
      durationMs: 1500,
    });
  });

  it("fora do contrato vira resumo vazio", () => {
    expect(parseScanSummary(null).checksRun).toBeNull();
    expect(parseScanSummary({ checks_run: "1" } as never).checksSkipped).toEqual([]);
  });
});
