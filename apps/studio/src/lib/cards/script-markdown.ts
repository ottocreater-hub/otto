import type { AnyExtension } from "@tiptap/core";
import { TaskItem } from "@tiptap/extension-task-item";
import { TaskList } from "@tiptap/extension-task-list";
import { Markdown, MarkdownManager } from "@tiptap/markdown";
import { Placeholder } from "@tiptap/extension-placeholder";
import StarterKit from "@tiptap/starter-kit";
import { Marked, Tokenizer, type Tokens } from "marked";

/**
 * Editor do roteiro (estilo Notion): o valor guardado continua sendo texto Markdown no campo `script`.
 * Estas extensões servem ao editor e aos testes (que convertem Markdown ↔ documento sem navegador).
 *
 * `breaks: true` faz uma quebra de linha simples virar quebra visível: roteiros antigos em texto puro
 * (uma fala por linha) continuam aparecendo como foram escritos.
 */
const MARKED_OPTIONS = { breaks: true } as const;

/**
 * O que o editor não sabe mostrar (HTML, tabela, imagem, referência) fica como texto escrito.
 * Sem isto o trecho sumia da tela e era apagado do cartão na primeira edição.
 */
function literalMarked() {
  const none = () => undefined;
  return new Marked({
    tokenizer: {
      html: none,
      tag: none,
      table: none,
      def: none,
      link(src) {
        const { state } = this.lexer;
        const { inLink } = state;
        // Solta, a imagem vira "!" seguido de um link com o mesmo endereço.
        if (src.startsWith("!") && !inLink) return undefined;
        const token = Tokenizer.prototype.link.call(this, src);
        state.inLink = inLink; // o marked desliga a marca ao fechar um link, mesmo um de dentro
        if (!token) return undefined;
        // Imagem dentro de link: o editor não guarda os dois endereços, então ela fica escrita.
        if (token.type === "image") {
          const text = token.raw.replace(this.rules.inline.anyPunctuation, "$1");
          return { type: "text", raw: token.raw, text } as unknown as Tokens.Link;
        }
        // Espaço no endereço (<assim>) estragaria o link na segunda gravação.
        const href = token.href.replace(/ /g, "%20");
        // Sem rótulo não sobraria nada para carregar o endereço: ele mesmo vira o rótulo.
        if (token.text.trim() === "" && href) {
          return { ...token, href, text: href, tokens: [{ type: "text", raw: href, text: href }] };
        }
        return { ...token, href };
      },
    },
  }) as unknown as typeof import("marked").marked;
}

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
    Markdown.configure({ marked: literalMarked(), markedOptions: MARKED_OPTIONS }),
  ];
}

/**
 * O editor acrescenta sozinho uma linha vazia depois de lista, citação, título, divisor ou código, e avisa
 * "mudou" mesmo quando a pessoa só clicou. Só vale gravar quando a própria ação mexeu no texto.
 */
export function changedByPerson(transaction: { docChanged: boolean }): boolean {
  return transaction.docChanged;
}

let manager: MarkdownManager | null = null;
function headlessManager(): MarkdownManager {
  manager ??= new MarkdownManager({
    marked: literalMarked(),
    markedOptions: MARKED_OPTIONS,
    extensions: baseExtensions(),
  });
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
 * Endereço solto é gravado só como endereço, e não como [endereço](endereço). Só quando a leitura
 * continua idêntica; na dúvida, fica a forma longa.
 */
export function compactLinks(markdown: string): string {
  const short = markdown.replace(/(?<!!)\[(https?:\/\/[^\s[\]()]+)\]\(\1\)/g, "$1");
  if (short === markdown) return markdown;
  const read = (text: string) => JSON.stringify(parseScript(text));
  return read(short) === read(markdown) ? short : markdown;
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
