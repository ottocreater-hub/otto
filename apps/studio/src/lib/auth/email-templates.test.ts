import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { LOCALES } from "@/i18n/locales";

const root = resolve(__dirname, "../../../../../supabase");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

const files = { confirmation: "templates/confirmation.html", recovery: "templates/recovery.html" };

describe("templates de e-mail do Auth", () => {
  it.each(Object.entries(files))("%s tem um ramo por idioma e cai em inglês", (_name, path) => {
    const html = read(path);
    // `printf "%v"` evita erro do Go template quando o usuário não tem `locale` (cadastro antigo).
    expect(html).toContain('printf "%v" .Data.locale');
    expect(html).not.toMatch(/eq\s+\.Data\.locale/);
    for (const locale of LOCALES.filter((l) => l !== "en")) {
      expect(html).toContain(`eq $locale "${locale}"`);
    }
    expect(html).toMatch(/\{\{\s*else\s*\}\}/);
  });

  it("a confirmação usa o link do Auth", () => {
    expect(read(files.confirmation)).toContain('href="{{ .ConfirmationURL }}"');
  });

  it("a recuperação leva o hash à página /confirm, que só o consome no botão", () => {
    const html = read(files.recovery);
    expect(html).toContain(
      'href="{{ .SiteURL }}/confirm?token_hash={{ .TokenHash }}&type=recovery"',
    );
    // O link padrão só funcionaria no navegador que pediu (PKCE).
    expect(html).not.toContain(".ConfirmationURL");
  });

  it("a configuração aponta os dois templates e os assuntos seguem o mesmo idioma", () => {
    const config = read("config.jsonc");
    for (const path of Object.values(files)) expect(config).toContain(`./supabase/${path}`);
    expect(config).not.toMatch(/eq\s+\.Data\.locale/);
    for (const locale of LOCALES.filter((l) => l !== "en")) {
      expect(config).toContain(`eq (printf \\"%v\\" .Data.locale) \\"${locale}\\"`);
    }
  });
});
