import { describe, expect, it } from "vitest";
import { resolveConfig } from "./config";
import { canOpenExternally, classifyNavigation, isAppUrl } from "./navigation";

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
