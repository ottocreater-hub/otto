import { describe, expect, it } from "vitest";
import { waitlistErrorCode } from "./constants";

describe("waitlistErrorCode", () => {
  it("não mostra erro fora do estado de erro ou quando o erro é do campo", () => {
    expect(waitlistErrorCode({ status: "idle" })).toBeNull();
    expect(waitlistErrorCode({ status: "success" })).toBeNull();
    expect(
      waitlistErrorCode({ status: "error", fieldErrors: { email: "invalid_email" } }),
    ).toBeNull();
  });

  it("escolhe pelo código: limite de tentativas ou falha genérica", () => {
    expect(waitlistErrorCode({ status: "error", code: "rate_limited" })).toBe("rate_limited");
    expect(waitlistErrorCode({ status: "error", code: "waitlist_failed" })).toBe("waitlist_failed");
    expect(waitlistErrorCode({ status: "error" })).toBe("waitlist_failed");
  });
});
