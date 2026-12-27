import { describe, expect, it } from "vitest";
import { canHoldLeave } from "./leave";

const BROWSER =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/140.0 Safari/537.36";

describe("canHoldLeave", () => {
  it("no navegador, segura", () => {
    expect(canHoldLeave(BROWSER)).toBe(true);
  });

  it.each([
    ["0.1.0", false],
    ["0.2.0", false],
    ["0.2.10", false],
    ["0.3.0", true],
    ["0.10.0", true],
    ["1.0.0", true],
  ])("no aplicativo %s: %s", (version, holds) => {
    expect(canHoldLeave(`${BROWSER} OttoDesktop/${version}`)).toBe(holds);
  });

  it.each(["OttoDesktop", "OttoDesktop/", "OttoDesktop/abc"])(
    "versão ilegível (%s): não segura",
    (mark) => {
      expect(canHoldLeave(`${BROWSER} ${mark}`)).toBe(false);
    },
  );
});
