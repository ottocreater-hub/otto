import type { AnyExtension } from "@tiptap/core";
import { TaskItem } from "@tiptap/extension-task-item";
import { TaskList } from "@tiptap/extension-task-list";
import { Markdown, MarkdownManager } from "@tiptap/markdown";
import { Placeholder } from "@tiptap/extension-placeholder";
import StarterKit from "@tiptap/starter-kit";

/**
 * Editor do roteiro (estilo Notion): o valor guardado continua sendo texto Markdown no campo `script`.
 * Estas extensões servem ao editor e aos testes (que convertem Markdown ↔ documento sem navegador).
 *
 * `breaks: true` faz uma quebra de linha simples virar quebra visível: roteiros antigos em texto puro
 * (uma fala por linha) continuam aparecendo como foram escritos.
 */
const MARKED_OPTIONS = { breaks: true } as const;

/** Blocos e marcas que o Markdown consegue guardar (sem sublinhado, que não existe em Markdown). */
function baseExtensions(checkboxLabel?: (text: string) => string): AnyExtension[] {
  return [
    StarterKit.configure({
      underline: false,
      link: {
        openOnClick: false,
        autolink: true,
        HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" },
      },
    }),
    TaskList,
    TaskItem.configure({
      nested: true,
      ...(checkboxLabel
        ? { a11y: { checkboxLabel: (node) => checkboxLabel(node.textContent) } }
        : {}),
    }),
  ];
}

export function scriptExtensions(
  placeholder: string,
  checkboxLabel?: (text: string) => string,
): AnyExtension[] {
  return [
    ...baseExtensions(checkboxLabel),
    Placeholder.configure({ placeholder }),
    Markdown.configure({ markedOptions: MARKED_OPTIONS }),
  ];
}

let manager: MarkdownManager | null = null;
function headlessManager(): MarkdownManager {
  manager ??= new MarkdownManager({ markedOptions: MARKED_OPTIONS, extensions: baseExtensions() });
  return manager;
}

/** Markdown → o que o editor mostra (JSON do documento). Usado nos testes. */
export function parseScript(markdown: string) {
  return headlessManager().parse(markdown);
}

/** Documento do editor → o Markdown que vai para o campo `script`. Usado nos testes. */
export function serializeScript(doc: ReturnType<typeof parseScript>): string {
  return headlessManager().serialize(doc);
}

/** Ida e volta: o que o campo guardaria se a pessoa abrisse o roteiro e mexesse nele. */
export function normalizeScript(markdown: string): string {
  return serializeScript(parseScript(markdown));
}

/**
 * Endereço digitado na barrinha de link → endereço seguro, ou `null` se não serve.
 * Aceita http(s), mailto e tel; "site.com/x" ganha https://. Nada de `javascript:` e parecidos.
 */
export function normalizeLinkUrl(raw: string): string | null {
  const url = raw.trim();
  if (url === "" || /\s/.test(url)) return null;
  if (/^(https?:\/\/|mailto:|tel:)\S+$/i.test(url)) return url;
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return null;
  if (/^[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)+(:\d+)?([/?#]\S*)?$/u.test(url)) return `https://${url}`;
  return null;
}

/** Texto colado que parece Markdown (títulos, listas, checklist, citação, divisor, código ou negrito). */
export function looksLikeMarkdown(text: string): boolean {
  return /^(#{1,6} |[-*+] |\d+[.)] |> |- \[[ xX]\] |```|---\s*$)|\*\*\S|\]\(\S+\)/m.test(text);
}
