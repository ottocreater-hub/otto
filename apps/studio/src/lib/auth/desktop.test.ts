import { describe, expect, it } from "vitest";
import {
  desktopAuthorizePath,
  desktopCallbackUrl,
  desktopVersion,
  isDesktopApp,
  parseDesktopRequest,
  pendingDesktopPath,
} from "./desktop";
import { isProtectedPath, safeNextPath } from "./paths";

const request = { state: "s".repeat(43), challenge: "c".repeat(43) };
const path = desktopAuthorizePath(request);

describe("pedido de login do aplicativo", () => {
  it("aceita só os formatos combinados com o app", () => {
    expect(parseDesktopRequest(request.state, request.challenge)).toEqual(request);
    for (const [state, challenge] of [
      ["curto", request.challenge],
      [`${request.state}&code=1`, request.challenge],
      [request.state, "c".repeat(42)],
      [request.state, `${"c".repeat(42)}=`],
      [[request.state], request.challenge],
      [request.state, undefined],
    ]) {
      expect(parseDesktopRequest(state, challenge)).toBeNull();
    }
  });

  it("o destino sobrevive ao filtro de ?next=, e só este caminho exato", () => {
    expect(safeNextPath(path)).toBe(path);
    expect(isProtectedPath("/desktop/authorize")).toBe(true);
    for (const other of [
      "/desktop",
      "/desktop/authorize/x",
      "/desktop/exchange",
      "/desktop/login",
    ]) {
      expect(isProtectedPath(other)).toBe(false);
      expect(safeNextPath(other)).toBe("/today");
    }
  });

  it("o cookie só leva à página de autorização", () => {
    expect(pendingDesktopPath(path)).toBe(path);
    for (const other of [
      undefined,
      "/board",
      "/desktop/authorize",
      "//evil.test/desktop/authorize?x=1",
      "https://evil.test/",
      "otto://auth/callback",
    ]) {
      expect(pendingDesktopPath(other)).toBeNull();
    }
  });

  it("o retorno é sempre otto://auth/callback", () => {
    expect(desktopCallbackUrl("abc", "def")).toBe("otto://auth/callback?code=abc&state=def");
  });

  it("reconhece o app pelo user agent", () => {
    expect(isDesktopApp("Mozilla/5.0 Electron/40 OttoDesktop/0.1.0")).toBe(true);
    for (const ua of [null, "Mozilla/5.0 Safari/605", "NotOttoDesktop/1.0", "OttoDesktop"]) {
      expect(isDesktopApp(ua)).toBe(false);
    }
  });
});

describe("versão do aplicativo", () => {
  it("sai do user agent; no navegador não há", () => {
    expect(desktopVersion("Mozilla/5.0 Safari/537.36 OttoDesktop/0.3.0")).toBe("0.3.0");
    expect(desktopVersion("OttoDesktop/0.10")).toBe("0.10");
    for (const ua of ["Mozilla/5.0 Chrome/140.0", "OttoDesktop/", "", null]) {
      expect(desktopVersion(ua)).toBeNull();
    }
  });
});
