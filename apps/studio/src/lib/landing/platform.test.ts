import { describe, expect, it } from "vitest";
import { detectDesktopPlatform, PLATFORM_SCRIPT, type DesktopPlatform } from "./platform";

const WEBKIT = "AppleWebKit/605.1.15 (KHTML, like Gecko)";
const BLINK = "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0";

const CASES: [name: string, userAgent: string, touch: number, expected: DesktopPlatform][] = [
  [
    "Mac com Safari",
    `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${WEBKIT} Version/18.0 Safari/605.1.15`,
    0,
    "mac",
  ],
  [
    "Mac com Chrome",
    `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${BLINK} Safari/537.36`,
    0,
    "mac",
  ],
  [
    "Mac com Firefox",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:143.0) Gecko/20100101 Firefox/143.0",
    0,
    "mac",
  ],
  [
    "Windows com Edge",
    `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${BLINK} Safari/537.36 Edg/141.0.0.0`,
    0,
    "windows",
  ],
  [
    "Windows com tela de toque",
    `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${BLINK} Safari/537.36`,
    10,
    "windows",
  ],
  ["Linux", `Mozilla/5.0 (X11; Linux x86_64) ${BLINK} Safari/537.36`, 0, "other"],
  ["ChromeOS", `Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) ${BLINK} Safari/537.36`, 0, "other"],
  [
    "iPhone",
    `Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) ${WEBKIT} Version/18.0 Mobile/15E148 Safari/604.1`,
    5,
    "other",
  ],
  [
    "iPad no modo de computador (se diz Mac)",
    `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${WEBKIT} Version/18.0 Safari/605.1.15`,
    5,
    "other",
  ],
  [
    "iPad no modo de celular",
    `Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) ${WEBKIT} Version/18.0 Mobile/15E148 Safari/604.1`,
    5,
    "other",
  ],
  ["Android", `Mozilla/5.0 (Linux; Android 10; K) ${BLINK} Mobile Safari/537.36`, 5, "other"],
  ["vazio", "", 0, "other"],
];

describe("detectDesktopPlatform", () => {
  it.each(CASES)("%s", (_name, userAgent, touch, expected) => {
    expect(detectDesktopPlatform(userAgent, touch)).toBe(expected);
  });
});

describe("PLATFORM_SCRIPT", () => {
  it.each(CASES)("marca a página: %s", (_name, userAgent, touch, expected) => {
    const document = { documentElement: { dataset: {} as { os?: string } } };
    // O texto exato que vai para o navegador, rodando só com o que ele recebe.
    new Function("document", "navigator", PLATFORM_SCRIPT)(document, {
      userAgent,
      maxTouchPoints: touch,
    });
    expect(document.documentElement.dataset.os).toBe(expected);
  });
});
