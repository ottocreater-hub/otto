import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DRAFT_KEY,
  DRAFT_TTL_MS,
  draftPath,
  readFields,
  saveDraft,
  takeDraft,
  type FieldElement,
} from "./form-draft";

function el(
  tagName: string,
  attrs: { id?: string; type?: string; value?: string } & Record<string, string | undefined> = {},
): FieldElement {
  const { id = "", type, value, ...rest } = attrs;
  return {
    tagName,
    id,
    type,
    value,
    getAttribute: (name) => (name === "name" ? (rest.name ?? null) : (rest[name] ?? null)),
  };
}
const root = (...elements: FieldElement[]) => ({ querySelectorAll: () => elements });

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

describe("rascunho de formulário ao trocar de idioma", () => {
  it("guarda e-mail, nome e URL; NUNCA a senha nem a caixa de autorização", () => {
    const fields = readFields(
      root(
        el("INPUT", { id: "email", type: "email", value: "a@example.test" }),
        el("INPUT", { id: "password", type: "password", value: "segredo-123" }),
        el("INPUT", { id: "pw2", type: "text", value: "x", autocomplete: "new-password" }),
        el("INPUT", { id: "next", type: "hidden", value: "/dashboard" }),
        el("INPUT", { id: "url", type: "url", value: "https://demo.example.test" }),
        el("INPUT", { id: "vazio", type: "text", value: "" }),
        el("BUTTON", {
          id: "authorized",
          role: "checkbox",
          "aria-checked": "true",
          "data-no-draft": "",
        }),
        el("BUTTON", { id: "outra", role: "checkbox", "aria-checked": "true" }),
        el("INPUT", { name: "authorized", type: "checkbox", "aria-hidden": "true" }),
      ),
    );
    expect(fields).toEqual([
      { key: "email", value: "a@example.test" },
      { key: "url", value: "https://demo.example.test" },
      { key: "outra", checked: true },
    ]);
    expect(JSON.stringify(fields)).not.toContain("segredo-123");
    expect(JSON.stringify(fields)).not.toContain("authorized");
  });

  it("id gerado pelo useId (muda a cada montagem) usa o name como chave", () => {
    const fields = readFields(
      root(
        el("INPUT", {
          id: "_R_12npfk_-email",
          name: "email",
          type: "email",
          value: "a@example.test",
        }),
      ),
    );
    expect(fields).toEqual([{ key: "email", value: "a@example.test" }]);
  });

  it("a senha não chega ao storage, nem se o campo tiver outro tipo de texto no nome", () => {
    const storage = memoryStorage();
    saveDraft(
      storage,
      "/login",
      readFields(
        root(
          el("INPUT", { id: "email", type: "email", value: "a@example.test" }),
          el("INPUT", { id: "password", type: "password", value: "segredo-123" }),
        ),
      ),
    );
    expect(storage.map.get(DRAFT_KEY)).toContain("a@example.test");
    expect(storage.map.get(DRAFT_KEY)).not.toContain("segredo-123");
  });

  it("uso único, mesma tela com ou sem prefixo de idioma", () => {
    const storage = memoryStorage();
    saveDraft(storage, "/pt/waitlist", [{ key: "email", value: "a@example.test" }], 1000);
    expect(takeDraft(storage, "/en/waitlist", 2000)).toEqual([
      { key: "email", value: "a@example.test" },
    ]);
    expect(takeDraft(storage, "/en/waitlist", 2000)).toEqual([]);
  });

  it("descarta rascunho de outra tela, vencido ou malformado", () => {
    const storage = memoryStorage();
    saveDraft(storage, "/login", [{ key: "email", value: "a@example.test" }], 1000);
    expect(takeDraft(storage, "/signup", 2000)).toEqual([]);

    saveDraft(storage, "/login", [{ key: "email", value: "a@example.test" }], 1000);
    expect(takeDraft(storage, "/login", 1000 + DRAFT_TTL_MS + 1)).toEqual([]);

    storage.setItem(DRAFT_KEY, "{nao e json");
    expect(takeDraft(storage, "/login")).toEqual([]);

    storage.setItem(
      DRAFT_KEY,
      JSON.stringify({
        path: "/login",
        at: Date.now(),
        fields: [{ key: "<script>", value: "x" }, { key: "ok", value: 5 }, null],
      }),
    );
    expect(takeDraft(storage, "/login")).toEqual([]);
  });

  it("draftPath tira só o prefixo de idioma conhecido", () => {
    expect(draftPath("/pt")).toBe("/");
    expect(draftPath("/es/waitlist")).toBe("/waitlist");
    expect(draftPath("/login")).toBe("/login");
    expect(draftPath("/ptx/login")).toBe("/ptx/login");
  });

  it("a caixa de autorização do formulário de projeto está marcada com data-no-draft", () => {
    const source = readFileSync(
      join(process.cwd(), "src/components/project/new-project-form.tsx"),
      "utf8",
    );
    const checkbox = /<Checkbox\b[\s\S]*?\/>/.exec(source)?.[0] ?? "";
    expect(checkbox).toContain('id="authorized"');
    expect(checkbox).toContain("data-no-draft");
  });
});
