/**
 * Rascunho de formulário ao trocar de idioma (seletor-de-idioma.md: "o que a pessoa digitou fica").
 * A troca recarrega a página (o `[locale]` muda e o React remontaria o form vazio, deixando uma
 * cópia oculta com ids repetidos). Antes de recarregar, os campos de texto e caixas de marcar vão para
 * o `sessionStorage` (só dessa aba, 15 s, lido uma vez e apagado). SENHA NUNCA entra aqui: nem
 * `password`, nem campo oculto, nem arquivo. Quem trocou o idioma digita a senha de novo.
 * Campo com `data-no-draft` (ex.: a caixa de autorização do projeto) também fica de fora: um
 * consentimento tem que ser um ato da pessoa sobre o texto que está na tela, nunca restaurado.
 */
export const DRAFT_KEY = "dino:form-draft";
export const DRAFT_TTL_MS = 15_000;
/** Marca (`data-no-draft`) o campo que nunca entra no rascunho nem é restaurado. */
export const NO_DRAFT_ATTRIBUTE = "data-no-draft";
const MAX_FIELDS = 20;
const MAX_VALUE_LENGTH = 2048;

export type DraftField = { key: string; value?: string; checked?: boolean };

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Elemento mínimo que o código lê, para testar sem DOM. */
export type FieldElement = {
  tagName: string;
  id: string;
  type?: string;
  value?: string;
  getAttribute(name: string): string | null;
};
export type FieldRoot = { querySelectorAll(selector: string): ArrayLike<FieldElement> };

const SKIPPED_TYPES = new Set([
  "password",
  "hidden",
  "file",
  "submit",
  "button",
  "reset",
  "image",
  "checkbox",
  "radio",
]);
const KEY_PATTERN = /^[A-Za-z][\w-]{0,63}$/;

/** Caminho sem o prefixo de idioma: `/pt/waitlist` e `/en/waitlist` são a mesma tela. */
export function draftPath(pathname: string): string {
  return pathname.replace(/^\/(?:en|es|pt)(?=\/|$)/, "") || "/";
}

/** Campos que valem guardar: texto com `id` (ou `name`) e caixas de marcar do Radix. Nunca senha. */
export function readFields(root: FieldRoot): DraftField[] {
  const fields: DraftField[] = [];
  const seen = new Set<string>();
  for (const el of Array.from(root.querySelectorAll("input, textarea, button[role=checkbox]"))) {
    if (fields.length >= MAX_FIELDS) break;
    if (el.getAttribute("aria-hidden") === "true" || el.getAttribute("tabindex") === "-1") continue;
    if (el.getAttribute(NO_DRAFT_ATTRIBUTE) !== null) continue;
    // `id` do useId (`_R_…`) muda a cada montagem: nesse caso a chave é o `name`.
    const key = KEY_PATTERN.test(el.id) ? el.id : (el.getAttribute("name") ?? "");
    if (!KEY_PATTERN.test(key) || seen.has(key)) continue;
    if (el.tagName === "BUTTON") {
      seen.add(key);
      fields.push({ key, checked: el.getAttribute("aria-checked") === "true" });
      continue;
    }
    const type = (el.type ?? "text").toLowerCase();
    if (SKIPPED_TYPES.has(type) || el.getAttribute("autocomplete")?.includes("password")) continue;
    if (!el.value) continue;
    seen.add(key);
    fields.push({ key, value: el.value.slice(0, MAX_VALUE_LENGTH) });
  }
  return fields;
}

export function saveDraft(
  storage: StorageLike,
  pathname: string,
  fields: DraftField[],
  now = Date.now(),
): void {
  try {
    if (fields.length === 0) return;
    storage.setItem(DRAFT_KEY, JSON.stringify({ path: draftPath(pathname), at: now, fields }));
  } catch {
    // Storage cheio ou bloqueado: a troca de idioma segue sem rascunho.
  }
}

/** Lê e apaga o rascunho (uso único). Devolve `[]` se for de outra tela, velho ou malformado. */
export function takeDraft(storage: StorageLike, pathname: string, now = Date.now()): DraftField[] {
  let raw: string | null = null;
  try {
    raw = storage.getItem(DRAFT_KEY);
    storage.removeItem(DRAFT_KEY);
  } catch {
    return [];
  }
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return [];
    const { path, at, fields } = parsed as { path?: unknown; at?: unknown; fields?: unknown };
    if (path !== draftPath(pathname)) return [];
    if (typeof at !== "number" || now - at > DRAFT_TTL_MS || now < at) return [];
    if (!Array.isArray(fields)) return [];
    return fields.flatMap((field): DraftField[] => {
      if (typeof field !== "object" || field === null) return [];
      const { key, value, checked } = field as Record<string, unknown>;
      if (typeof key !== "string" || !KEY_PATTERN.test(key)) return [];
      if (typeof value === "string") return [{ key, value: value.slice(0, MAX_VALUE_LENGTH) }];
      if (typeof checked === "boolean") return [{ key, checked }];
      return [];
    });
  } catch {
    return [];
  }
}
