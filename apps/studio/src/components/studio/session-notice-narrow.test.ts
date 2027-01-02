/**
 * Em 320 px o aviso de sessão encerrada não pode cobrir as abas de etapa do quadro. O teste não tem tela (a medida foi
 * feita no navegador); ele segura as regras que fazem o aviso caber.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("aviso de sessão encerrada em tela estreita", () => {
  const css = read("../../app/globals.css");
  const narrow = css.slice(css.indexOf("@media (max-width: 359px)"));

  it("desce até a barra de baixo, depois da regra que vale para todo aviso fixo", () => {
    expect(narrow).toMatch(/:has\(\.session-toast\) \{\s*bottom: calc\(4rem \+ env/);
    expect(css.indexOf(":has(.unsaved-toast)")).toBeLessThan(css.indexOf(":has(.session-toast)"));
  });

  it("perde o ícone e esconde o botão de criar", () => {
    expect(narrow).toMatch(/\.session-toast \[data-icon\] \{\s*display: none !important/);
    expect(narrow).toMatch(/body:has\(\.session-toast\) \[data-fab\] \{\s*display: none/);
    // sem o ícone, os botões não podem avançar para fora do aviso
    expect(read("./session-gone-notice.tsx")).toContain("min-[360px]:max-md:-ml-6");
  });
});
