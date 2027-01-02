import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, LOCALES, isLocale, localeFromSegment, segmentOf } from "./locales";
import { classifyPath, hasScreen } from "./routing";

describe("segmentos de URL", () => {
  it("en/es/pt ↔ en/es/pt-BR, sem aceitar pt-BR no URL", () => {
    expect(LOCALES.map(segmentOf)).toEqual(["en", "es", "pt"]);
    expect(localeFromSegment("pt")).toBe("pt-BR");
    expect(localeFromSegment("pt-BR")).toBeNull();
    expect(localeFromSegment("fr")).toBeNull();
    expect(localeFromSegment(undefined)).toBeNull();
  });

  it("isLocale aceita só valores da lista", () => {
    expect(isLocale("pt-BR")).toBe(true);
    expect(isLocale("pt")).toBe(false);
    expect(isLocale(DEFAULT_LOCALE)).toBe(true);
    expect(isLocale(5)).toBe(false);
  });
});

describe("classifyPath", () => {
  it.each([
    ["/api/cards", { type: "pass" }],
    ["/api", { type: "pass" }],
    ["/auth/callback", { type: "pass" }],
    ["/auth/session-expired", { type: "pass" }],
    ["/_next/data/x.json", { type: "pass" }],
    ["/robots.txt", { type: "pass" }],
    ["/sitemap.xml", { type: "pass" }],
    ["/", { type: "root" }],
    ["/waitlist", { type: "legacy-waitlist" }],
    ["/en", { type: "public-prefixed", locale: "en" }],
    ["/es", { type: "public-prefixed", locale: "es" }],
    ["/pt", { type: "public-prefixed", locale: "pt-BR" }],
    ["/pt/waitlist", { type: "public-prefixed", locale: "pt-BR" }],
    ["/pt/signup", { type: "cookie-route-prefixed", locale: "pt-BR", rest: "/signup" }],
    ["/es/login", { type: "cookie-route-prefixed", locale: "es", rest: "/login" }],
    ["/en/board", { type: "cookie-route-prefixed", locale: "en", rest: "/board" }],
    ["/pt/connect/abc", { type: "cookie-route-prefixed", locale: "pt-BR", rest: "/connect/abc" }],
    ["/pt/qualquer-coisa", { type: "unknown-prefixed" }],
    ["/pt-BR", { type: "rewrite" }],
    ["/login", { type: "rewrite" }],
    ["/signup", { type: "rewrite" }],
    ["/board", { type: "rewrite" }],
    ["/connect/new", { type: "rewrite" }],
    ["/reset-password", { type: "rewrite" }],
    ["/confirm", { type: "rewrite" }],
    ["/nao-existe", { type: "rewrite" }],
  ])("%s", (pathname, expected) => {
    expect(classifyPath(pathname)).toEqual(expected);
  });
});

describe("login do aplicativo", () => {
  it("as rotas não têm idioma; a página de autorização tem, pelo cookie", () => {
    expect(classifyPath("/desktop/login")).toEqual({ type: "pass" });
    expect(classifyPath("/desktop/exchange")).toEqual({ type: "pass" });
    expect(classifyPath("/desktop/latest")).toEqual({ type: "pass" });
    expect(classifyPath("/desktop/authorize")).toEqual({ type: "rewrite" });
    expect(classifyPath("/pt/desktop/authorize")).toMatchObject({
      type: "cookie-route-prefixed",
      rest: "/desktop/authorize",
    });
  });
});

describe("hasScreen", () => {
  const app = fileURLToPath(new URL("../app/[locale]", import.meta.url));
  // `(grupo)` não entra no endereço e `[id]` vira um valor qualquer; `missing` é a própria 404.
  const screens = readdirSync(app, { recursive: true, encoding: "utf8" })
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => /(^|\/)page\.tsx$/.test(file) && !file.startsWith("missing/"))
    .map((file) =>
      file
        .split("/")
        .slice(0, -1)
        .filter((part) => !part.startsWith("("))
        .map((part) => (part.startsWith("[") ? "/abc" : `/${part}`))
        .join(""),
    );

  it("conhece todas as telas que existem", () => {
    expect(screens.length).toBeGreaterThan(10);
    expect(screens.filter((screen) => !hasScreen(screen))).toEqual([]);
  });

  it.each([
    "/nada",
    "/today/nada",
    "/cards",
    "/cards/a/b",
    "/login/x",
    "/waitlist",
    "/desktop",
    "/privacy/x",
  ])("%s não é tela", (path) => expect(hasScreen(path)).toBe(false));
});
