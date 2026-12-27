import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { changedByPerson, scriptExtensions } from "@/lib/cards/script-markdown";

/** Editor sem tela, com as mesmas extensões (e plugins) da ficha. */
function open(markdown: string) {
  const editor = new Editor({
    element: null,
    extensions: scriptExtensions(""),
    content: markdown,
    contentType: "markdown",
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  const seen = { updates: 0, saves: 0 };
  editor.on("update", ({ transaction }) => {
    seen.updates += 1;
    if (changedByPerson(transaction)) seen.saves += 1;
  });
  return { editor, seen };
}

describe("só abrir o roteiro não grava", () => {
  it.each([
    ["lista", "a\n\n- um"],
    ["lista numerada", "a\n\n1. um"],
    ["checklist", "a\n\n- [ ] um"],
    ["citação", "a\n\n> um"],
    ["título", "a\n\n## um"],
    ["divisor", "a\n\n---"],
    ["código", "a\n\n```\num\n```"],
    ["espaços no fim das linhas", "fala um   \nfala dois  \n\n- item   \n"],
  ])("termina em %s", (_, markdown) => {
    const { editor, seen } = open(markdown);
    // Clicar no texto: só o foco, sem mexer em nada.
    editor.view.dispatch(editor.state.tr.setMeta("focus", { event: null }));
    // O editor acrescenta a linha vazia e avisa, mas não é a pessoa.
    expect(seen).toEqual({ updates: 1, saves: 0 });
    editor.view.dispatch(editor.state.tr.insertText("z", 1));
    expect(seen.saves).toBe(1);
  });
});
