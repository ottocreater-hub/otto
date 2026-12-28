import { afterEach, describe, expect, it, vi } from "vitest";
import { fitTextarea } from "./fit-textarea";

/** Caixa de mentira: a cópia medida tem 20 px por linha de 10 letras. */
function box(value: string) {
  const node = {
    value,
    placeholder: "uma dica de duas linhas",
    offsetWidth: 100,
    style: {} as Record<string, string>,
    cloneNode: () => ({
      value: "",
      style: {},
      removeAttribute() {},
      setAttribute() {},
      remove() {},
      get scrollHeight() {
        return Math.ceil(this.value.length / 10) * 20;
      },
    }),
    before() {},
  };
  return node;
}
const fit = (node: ReturnType<typeof box>) => fitTextarea(node as unknown as HTMLTextAreaElement);

function browser({ fieldSizing }: { fieldSizing: boolean }) {
  vi.stubGlobal("CSS", { supports: () => fieldSizing });
  vi.stubGlobal("window", { addEventListener() {}, removeEventListener() {} });
}

afterEach(() => void vi.unstubAllGlobals());

describe("fitTextarea", () => {
  it("com field-sizing, a caixa vazia reserva a altura da dica e solta quando há texto", () => {
    browser({ fieldSizing: true });
    const node = box("");
    fit(node);
    expect(node.style).toEqual({ minHeight: "60px" });
    node.value = "oi";
    fit(node);
    expect(node.style).toEqual({ minHeight: "" });
  });

  it("sem field-sizing, a altura segue o texto ou a dica", () => {
    browser({ fieldSizing: false });
    const node = box("");
    fit(node);
    expect(node.style).toEqual({ height: "60px" });
    node.value = "oi";
    fit(node);
    expect(node.style).toEqual({ height: "20px" });
  });
});
