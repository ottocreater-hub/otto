import { describe, expect, it } from "vitest";
import { pickLocale, STRINGS } from "./i18n";
import { statusPage } from "./status-page";

const html = (url: string) => decodeURIComponent(url.slice(url.indexOf(",") + 1));
const mascot = "data:image/png;base64,AAAA";

describe("telas do aplicativo", () => {
  it("mostra o Otto e o botão de tentar de novo", () => {
    const page = html(
      statusPage(
        { kind: "offline", retryUrl: "https://useotto.vercel.app/today" },
        STRINGS["pt-BR"],
        "pt-BR",
        mascot,
      ),
    );
    expect(page).toContain(`<img src="${mascot}"`);
    expect(page).toContain('<a href="https://useotto.vercel.app/today">Tentar de novo</a>');
    expect(page).toContain("default-src 'none'");
    expect(page).not.toContain("<script");
  });

  it("não deixa o endereço que falhou injetar HTML", () => {
    const page = html(
      statusPage(
        { kind: "offline", retryUrl: 'https://useotto.vercel.app/"><script>x</script>' },
        STRINGS.en,
        "en",
        mascot,
      ),
    );
    expect(page).not.toContain("<script");
  });

  it("oferece abrir de novo e cancelar enquanto espera o navegador, nos 3 idiomas", () => {
    for (const locale of ["pt-BR", "es", "en"] as const) {
      const t = STRINGS[locale];
      const page = html(
        statusPage(
          { kind: "sign-in", openUrl: "https://a.test/abrir", cancelUrl: "https://a.test/sair" },
          t,
          locale,
          mascot,
        ),
      );
      expect(page).toContain(`>${t.openAgain}</a>`);
      expect(page).toContain(`class="secondary" href="https://a.test/sair">${t.cancel}</a>`);
      expect(page).not.toContain("<script");
    }
  });

  it("não oferece botão enquanto abre", () => {
    const page = html(statusPage({ kind: "loading" }, STRINGS.es, "es", mascot));
    expect(page).toContain("Abriendo Otto…");
    expect(page).not.toContain("<a ");
  });

  it("tem faixa de arrastar em todas as telas e a barra lateral só quando pedida", () => {
    const offline = { kind: "offline", retryUrl: "https://a.test/" } as const;
    for (const status of [{ kind: "loading" }, offline] as const) {
      const column = html(statusPage(status, STRINGS.en, "en", mascot));
      expect(column).toContain('<div class="drag"></div>');
      expect(column).not.toContain('<div class="side">');
      const sidebar = html(statusPage(status, STRINGS.en, "en", mascot, "sidebar"));
      expect(sidebar).toContain('<div class="drag"></div>');
      expect(sidebar).toContain('<div class="side"></div>');
    }
  });

  it("escolhe o idioma pelo sistema", () => {
    expect(["pt-BR", "pt_PT", "es-419", "en-US", "fr", undefined].map(pickLocale)).toEqual([
      "pt-BR",
      "pt-BR",
      "es",
      "en",
      "en",
      "en",
    ]);
  });
});
