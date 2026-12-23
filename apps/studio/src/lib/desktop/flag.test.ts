import { describe, expect, it } from "vitest";
import { DESKTOP_SCRIPT, desktopPlatform } from "@/lib/desktop/flag";

const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/150 Safari/537.36";
const WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/150 Safari/537.36";
const LINUX = "Mozilla/5.0 (X11; Linux x86_64) Chrome/150 Safari/537.36";

/** Roda o texto do `<head>` com um `navigator` e um `document` de mentira. */
function runScript(userAgent: string): string | null {
  let value: string | null = null;
  const document = {
    documentElement: { setAttribute: (_: string, v: string) => (value = v) },
  };
  new Function("navigator", "document", DESKTOP_SCRIPT)({ userAgent }, document);
  return value;
}

describe("marca do aplicativo de computador", () => {
  it.each([
    [`${MAC} OttoDesktop/0.1.0`, "mac"],
    [`${WIN} OttoDesktop/0.2.0`, "win"],
    [MAC, null],
    [WIN, null],
    [`${LINUX} OttoDesktop/0.2.0`, null],
    [`${MAC} OttoDesktop/`, null],
    [`${MAC} NotOttoDesktop/1`, null],
  ])("%s → %s", (userAgent, expected) => {
    expect(desktopPlatform(userAgent)).toBe(expected);
    expect(runScript(userAgent)).toBe(expected);
  });
});
