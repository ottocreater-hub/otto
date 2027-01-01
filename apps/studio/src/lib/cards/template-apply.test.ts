import { describe, expect, it } from "vitest";
import { normalizeScript } from "./script-markdown";
import { templatePatch, templateUndo, type TemplateFields, undoNotice } from "./template-apply";

const empty: TemplateFields = { hook: "", script: "", template_ref: null };
const full = {
  hook: "Gancho do modelo",
  script: "## Itens\n\n- um\n- dois\n",
  template_ref: "ready:list",
};
const scriptOnly = { hook: "", script: "## Partes", template_ref: "own:1" };

describe("o que o modelo grava", () => {
  it("modelo sem gancho não manda gancho", () => {
    expect(templatePatch(scriptOnly)).toEqual({ script: "## Partes", template_ref: "own:1" });
  });
  it("modelo sem roteiro não manda roteiro", () => {
    expect(templatePatch({ hook: "Oi", script: " \n", template_ref: "own:2" })).toEqual({
      hook: "Oi",
      template_ref: "own:2",
    });
  });
  it("modelo completo manda os três", () => {
    expect(templatePatch(full)).toEqual(full);
  });
});

describe("Desfazer", () => {
  it("sem mexer em nada, devolve tudo", () => {
    expect(templateUndo(empty, full, [full, full])).toEqual(empty);
  });
  it("gancho escrito depois de um modelo sem gancho fica", () => {
    const applied = templatePatch(scriptOnly);
    const now = { ...empty, ...applied, hook: "gancho que eu acabei de escrever" };
    expect(templateUndo(empty, applied, [now])).toEqual({ script: "", template_ref: null });
  });
  it("gancho do modelo completado pela pessoa fica", () => {
    const now = { ...full, hook: "Gancho do modelo, do meu jeito" };
    expect(templateUndo(empty, full, [now])).toEqual({ script: "", template_ref: null });
  });
  it("roteiro mudado depois fica, com a origem; o gancho intocado volta", () => {
    const now = { ...full, script: `${full.script}- três\n` };
    expect(templateUndo(empty, full, [now])).toEqual({ hook: "" });
  });
  it("mudança que só está gravada (ficha fechada) ou só na tela também vale", () => {
    const written = { ...full, hook: "meu", script: "meu roteiro" };
    expect(templateUndo(empty, full, [written])).toEqual({});
    expect(templateUndo(empty, full, [written, full])).toEqual({});
    expect(templateUndo(empty, full, [full, written])).toEqual({});
  });
  it("roteiro reescrito pelo editor não conta como mudança", () => {
    const now = { ...full, script: normalizeScript(full.script) };
    expect(templateUndo(empty, full, [now])).toEqual(empty);
    expect(templateUndo(empty, full, [{ ...full, script: `${now.script}\n\n&nbsp;` }])).toEqual(
      empty,
    );
  });
  it("origem trocada por outro caminho fica", () => {
    expect(templateUndo(empty, full, [{ ...full, template_ref: "ready:myth" }])).toEqual({
      hook: "",
      script: "",
    });
  });
  it("cartão que não existe mais: nada", () => {
    expect(templateUndo(empty, full, [])).toEqual({});
  });
});

describe("undoNotice", () => {
  const both = { hook: "g", script: "r" };

  it("avisa quando nada voltou", () => {
    expect(undoNotice(both, {})).toBe("undoNothing");
    expect(undoNotice({ hook: "g" }, { template_ref: null })).toBe("undoNothing");
  });

  it("diz qual dos dois ficou", () => {
    expect(undoNotice(both, { hook: "" })).toBe("undoOnlyHook");
    expect(undoNotice(both, { script: "" })).toBe("undoOnlyScript");
  });

  it("não avisa quando tudo o que o modelo pôs voltou", () => {
    expect(undoNotice(both, { hook: "", script: "" })).toBeNull();
    expect(undoNotice({ hook: "g" }, { hook: "" })).toBeNull();
    expect(undoNotice({ script: "r" }, { script: "" })).toBeNull();
  });
});
