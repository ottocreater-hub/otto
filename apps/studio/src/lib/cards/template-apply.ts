/** "Usar um modelo" num cartão que já existe: o que gravar e o que o "Desfazer" pode devolver. */
import type { CardFields } from "./model";
import { normalizeScript } from "./script-markdown";

export type TemplateFields = Pick<CardFields, "hook" | "script" | "template_ref">;

/**
 * Gancho ou roteiro que o modelo não tem fica de fora da gravação: mandar vazio apagaria o que foi escrito em
 * outro lugar (o Claude) antes de a tela reler.
 */
export function templatePatch(picked: TemplateFields): Partial<TemplateFields> {
  const patch: Partial<TemplateFields> = { template_ref: picked.template_ref };
  if (picked.hook.trim() !== "") patch.hook = picked.hook;
  if (picked.script.trim() !== "") patch.script = picked.script;
  return patch;
}

/** O editor reescreve o Markdown (linhas, espaços) quando a pessoa mexe: isso sozinho não é mudança. */
const sameScript = (a: string, b: string) => {
  const key = (md: string) => normalizeScript(md).replace(/(?:\s|&nbsp;)+$/, "");
  return a === b || key(a) === key(b);
};

/**
 * Só volta o que ainda está como o modelo deixou, em todas as versões que se conhece do cartão (a da tela e a
 * gravada). O que a pessoa (ou o Claude) mudou depois fica. A origem volta junto com o roteiro.
 */
export function templateUndo(
  before: TemplateFields,
  applied: Partial<TemplateFields>,
  now: readonly TemplateFields[],
): Partial<TemplateFields> {
  const undo: Partial<TemplateFields> = {};
  if (now.length === 0) return undo;
  if (applied.hook !== undefined && now.every((f) => f.hook === applied.hook))
    undo.hook = before.hook;
  const left = applied.script ?? before.script;
  if (now.every((f) => sameScript(f.script, left))) {
    if (applied.script !== undefined) undo.script = before.script;
    if (now.every((f) => f.template_ref === applied.template_ref))
      undo.template_ref = before.template_ref;
  }
  return undo;
}

/** O aviso do "Desfazer" quando nem tudo voltou. `null`: voltou tudo o que o modelo tinha posto. */
export function undoNotice(
  applied: Partial<TemplateFields>,
  undo: Partial<TemplateFields>,
): "undoNothing" | "undoOnlyHook" | "undoOnlyScript" | null {
  const hook = undo.hook !== undefined;
  const script = undo.script !== undefined;
  if (!hook && !script) return "undoNothing";
  // Modelo só com um dos dois: voltar esse um já é desfazer tudo.
  if (applied.hook === undefined || applied.script === undefined) return null;
  if (!script) return "undoOnlyHook";
  return hook ? null : "undoOnlyScript";
}
