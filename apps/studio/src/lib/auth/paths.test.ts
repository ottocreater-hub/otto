import { describe, expect, it } from "vitest";
import { DEFAULT_AFTER_LOGIN, isGuestOnlyPath, isProtectedPath, safeNextPath } from "./paths";

describe("isProtectedPath", () => {
  it.each([
    "/board",
    "/board/x",
    "/calendar",
    "/connect/x",
    "/board/abc",
    "/connect",
    "/today",
    "/today/x",
    "/cards",
    "/cards/3429959b-0a35-44ed-8262-72c7fc92cd0f",
  ])("protege %s", (path) => expect(isProtectedPath(path)).toBe(true));

  it.each([
    "/",
    "/login",
    "/signup",
    "/boardx",
    "/auth/callback",
    "/api/cards",
    "/todayx",
    "/cardsx",
  ])("não protege %s", (path) => expect(isProtectedPath(path)).toBe(false));
});

describe("isGuestOnlyPath", () => {
  it("reconhece as páginas de convidado", () => {
    expect(isGuestOnlyPath("/login")).toBe(true);
    expect(isGuestOnlyPath("/signup")).toBe(true);
    expect(isGuestOnlyPath("/forgot-password")).toBe(true);
  });

  it("não inclui reset-password (precisa de sessão de recuperação)", () => {
    expect(isGuestOnlyPath("/reset-password")).toBe(false);
  });
});

describe("safeNextPath", () => {
  it("mantém caminhos internos protegidos, com query", () => {
    expect(safeNextPath("/calendar?view=week&d=2026-12-15")).toBe(
      "/calendar?view=week&d=2026-12-15",
    );
    expect(safeNextPath("/reset-password")).toBe("/reset-password");
  });

  it.each([
    undefined,
    null,
    42,
    "",
    "dashboard",
    "//evil.com",
    "/\\evil.com",
    "https://evil.com/board",
    "javascript:alert(1)",
    "/board\n//evil.com",
    "/\t/evil.com",
    "/login",
    "/auth/callback",
    "/api/cards",
    "/" + "a".repeat(600),
  ])("recusa %j e devolve o fallback", (value) => {
    expect(safeNextPath(value)).toBe("/today");
  });

  it("aceita voltar para /today e para a página de um cartão", () => {
    expect(safeNextPath("/today")).toBe("/today");
    expect(safeNextPath("/cards/abc?x=1")).toBe("/cards/abc?x=1");
  });

  it("usa o fallback informado", () => {
    expect(safeNextPath("//evil.com", "/board")).toBe("/board");
    expect(DEFAULT_AFTER_LOGIN).toBe("/today");
  });
});
