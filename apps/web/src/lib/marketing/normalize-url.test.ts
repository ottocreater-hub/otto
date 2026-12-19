import { describe, expect, it } from "vitest";
import { newProjectHref, normalizeAppUrl } from "./normalize-url";

describe("normalizeAppUrl", () => {
  it("acrescenta https:// quando falta", () => {
    expect(normalizeAppUrl("myapp.com")).toBe("https://myapp.com/");
    expect(normalizeAppUrl("  my-saas.lovable.app/path ")).toBe("https://my-saas.lovable.app/path");
  });

  it("mantém http e https", () => {
    expect(normalizeAppUrl("http://staging.myapp.com")).toBe("http://staging.myapp.com/");
    expect(normalizeAppUrl("https://myapp.com")).toBe("https://myapp.com/");
  });

  it("recusa vazio, outros protocolos e host sem ponto", () => {
    expect(normalizeAppUrl("")).toBeNull();
    expect(normalizeAppUrl("   ")).toBeNull();
    expect(normalizeAppUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeAppUrl("ftp://myapp.com")).toBeNull();
    expect(normalizeAppUrl("hello")).toBeNull();
  });

  it("recusa URL com usuário ou senha, para a credencial não cair no ?url=", () => {
    expect(normalizeAppUrl("https://user:secret@myapp.com")).toBeNull();
    expect(normalizeAppUrl("https://user@myapp.com")).toBeNull();
    expect(normalizeAppUrl("user:secret@myapp.com")).toBeNull();
    expect(normalizeAppUrl("https://:secret@myapp.com")).toBeNull();
  });
});

describe("newProjectHref", () => {
  it("codifica a URL", () => {
    expect(newProjectHref("https://myapp.com/")).toBe(
      "/projects/new?url=https%3A%2F%2Fmyapp.com%2F",
    );
  });
});
