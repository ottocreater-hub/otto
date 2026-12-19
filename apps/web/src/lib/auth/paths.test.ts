import { describe, expect, it } from "vitest";
import { isGuestOnlyPath, isProtectedPath, safeNextPath } from "./paths";

describe("isProtectedPath", () => {
  it.each([
    "/dashboard",
    "/dashboard/x",
    "/projects/new",
    "/projects/123",
    "/scans/abc",
    "/settings",
  ])("protege %s", (path) => expect(isProtectedPath(path)).toBe(true));

  it.each(["/", "/login", "/signup", "/dashboardx", "/auth/callback", "/api/projects"])(
    "não protege %s",
    (path) => expect(isProtectedPath(path)).toBe(false),
  );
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
    expect(safeNextPath("/projects/123?tab=evidence")).toBe("/projects/123?tab=evidence");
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
    "https://evil.com/dashboard",
    "javascript:alert(1)",
    "/dashboard\n//evil.com",
    "/\t/evil.com",
    "/login",
    "/auth/callback",
    "/api/projects",
    "/" + "a".repeat(600),
  ])("recusa %j e devolve o fallback", (value) => {
    expect(safeNextPath(value)).toBe("/dashboard");
  });

  it("usa o fallback informado", () => {
    expect(safeNextPath("//evil.com", "/projects")).toBe("/projects");
  });
});
