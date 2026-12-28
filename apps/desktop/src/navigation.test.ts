import { describe, expect, it } from "vitest";
import { resolveConfig } from "./config";
import {
  canOpenExternally,
  classifyNavigation,
  isAppUrl,
  isLandingUrl,
  isStaleHistory,
  signedInHint,
} from "./navigation";

const rules = resolveConfig();
const storage = rules.storageOrigins[0];

describe("navegação dentro da janela", () => {
  it.each([
    "https://useotto.vercel.app/today",
    "https://useotto.vercel.app/en/login?next=%2Ftoday",
    "https://useotto.vercel.app:443/",
    "HTTPS://USEOTTO.VERCEL.APP/board",
  ])("mantém %s", (url) => {
    expect(classifyNavigation(url, rules)).toBe("internal");
  });

  it.each([
    "https://useotto.vercel.app.evil.example/today",
    "https://useotto.vercel.app@evil.example/today",
    "https://evil.useotto.vercel.app/",
    "https://useotto.vercel.app:8443/",
    "https://github.com/ottocreater-hub/otto",
  ])("manda %s para o navegador", (url) => {
    expect(classifyNavigation(url, rules)).toBe("external");
    expect(isAppUrl(url, rules)).toBe(false);
  });

  it.each([
    "http://useotto.vercel.app/today",
    "blob:https://useotto.vercel.app/9f1c",
    "data:text/html,<script>alert(1)</script>",
    "javascript:alert(1)",
    "file:///etc/passwd",
    "mailto:a@example.test",
    "ms-msdt:/id",
    "/today",
    "",
  ])("bloqueia %j", (url) => {
    expect(classifyNavigation(url, rules)).toBe("block");
  });

  it("baixa a URL assinada do armazenamento", () => {
    const url = `${storage}/storage/v1/object/sign/card-images/a.png?token=t&download=`;
    expect(classifyNavigation(url, rules)).toBe("download");
  });

  it("não baixa outros endereços do armazenamento", () => {
    for (const path of [
      "/storage/v1/object/sign/card-images/a.png?token=t",
      "/storage/v1/object/public/card-images/a.png?download=",
      "/rest/v1/cards?download=",
    ]) {
      expect(classifyNavigation(`${storage}${path}`, rules)).toBe("external");
    }
  });

  it("aceita o armazenamento local só quando o aplicativo aponta para o computador", () => {
    const url = "http://127.0.0.1:54321/storage/v1/object/sign/card-images/a.png?download=";
    expect(classifyNavigation(url, rules)).toBe("block");
    expect(classifyNavigation(url, resolveConfig("http://localhost:3000"))).toBe("download");
  });
});

describe("janelas novas", () => {
  it("só entrega https ao navegador", () => {
    expect(canOpenExternally("https://example.test/a")).toBe(true);
    for (const url of ["http://example.test", "file:///tmp/a", "smb://host/share", "nada"]) {
      expect(canOpenExternally(url)).toBe(false);
    }
  });
});

describe("página de divulgação e histórico", () => {
  it.each(["/", "/pt", "/en", "/es", "/?utm=x", "/pt#preco"])("desvia %s", (path) => {
    expect(isLandingUrl(`https://useotto.vercel.app${path}`, rules)).toBe(true);
  });

  it.each(["/pt/login", "/pt/signup", "/pt/confirm", "/today", "/english"])(
    "deixa passar %s",
    (path) => {
      expect(isLandingUrl(`https://useotto.vercel.app${path}`, rules)).toBe(false);
    },
  );

  it("não desvia outro endereço", () => {
    expect(isLandingUrl("https://evil.example/", rules)).toBe(false);
  });

  it("limpa o histórico só ao sair de uma tela do app para o Otto", () => {
    const own = "data:text/html,abrindo";
    const otto = "https://useotto.vercel.app/today";
    expect(isStaleHistory(own, otto, rules)).toBe(true);
    expect(isStaleHistory(otto, own, rules)).toBe(false);
    expect(isStaleHistory(otto, otto, rules)).toBe(false);
    expect(isStaleHistory(own, own, rules)).toBe(false);
    expect(isStaleHistory("", otto, rules)).toBe(false);
  });
});

describe("moldura das telas do app", () => {
  it.each([
    "/today",
    "/board",
    "/calendar",
    "/cards/abc",
    "/connect",
    "/series",
    "/numbers",
    "/welcome",
  ])("vira barra lateral em %s", (path) => {
    expect(signedInHint(`https://useotto.vercel.app${path}`, rules)).toBe(true);
  });

  it.each(["/login?next=%2Ftoday", "/signup", "/forgot-password"])(
    "volta à coluna em %s",
    (path) => {
      expect(signedInHint(`https://useotto.vercel.app${path}`, rules)).toBe(false);
    },
  );

  it.each([
    "https://useotto.vercel.app/confirm",
    "https://useotto.vercel.app/pt/login",
    "https://evil.example/today",
    "data:text/html,/today",
  ])("não muda em %s", (url) => {
    expect(signedInHint(url, rules)).toBeNull();
  });
});
