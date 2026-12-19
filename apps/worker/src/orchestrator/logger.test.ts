import { Writable } from "node:stream";

import { describe, expect, it } from "vitest";

import { createLogger, describeError, hostForLog } from "./logger";

function capture() {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk: Buffer, _enc, cb) {
      lines.push(chunk.toString("utf8"));
      cb();
    },
  });
  return { lines, stream };
}

describe("logger", () => {
  it("redige chaves sensíveis em qualquer objeto de primeiro nível", () => {
    const { lines, stream } = capture();
    const log = createLogger("info", stream);
    log.info({
      event: "x",
      config: {
        key: "CANARYKEY",
        token: "CANARYTOKEN",
        authorization: "CANARYAUTH",
        cookie: "CANARYCOOKIE",
      },
    });
    log.info({ SUPABASE_SECRET_KEY: "CANARY_SERVICE", password: "CANARYPW" });
    const out = lines.join("");
    for (const canary of [
      "CANARYKEY",
      "CANARYTOKEN",
      "CANARYAUTH",
      "CANARYCOOKIE",
      "CANARY_SERVICE",
      "CANARYPW",
    ]) {
      expect(out).not.toContain(canary);
    }
    expect(out).toContain("[redacted]");
  });

  it("describeError nunca devolve a mensagem nem o stack", () => {
    const error = Object.assign(new Error("falhou em https://x.test/?token=CANARY123"), {
      code: "ECONNRESET",
    });
    const described = describeError(error);
    expect(JSON.stringify(described)).not.toContain("CANARY123");
    expect(described).toEqual({ error_name: "Error", error_code: "ECONNRESET" });
    expect(describeError("texto")).toEqual({ error_name: "NonError" });
  });

  it("hostForLog guarda só o host", () => {
    expect(hostForLog("https://app.example.test:8443/a/b?token=CANARY123#x")).toBe(
      "app.example.test:8443",
    );
    expect(hostForLog("não é url")).toBe("invalid");
  });
});
