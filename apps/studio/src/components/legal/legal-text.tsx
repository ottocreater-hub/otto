import type { ReactNode } from "react";

const INLINE = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)]+)\)/g;
const linkClass =
  "rounded-sm font-medium wrap-anywhere text-link underline underline-offset-4 outline-none focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid";

/** Negrito e link dentro de uma linha. */
function inline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    parts.push(text.slice(last, match.index));
    const [whole, strong, label, href] = match;
    parts.push(
      strong ? (
        <strong key={match.index} className="font-semibold text-foreground">
          {strong}
        </strong>
      ) : (
        <a key={match.index} href={href} rel="noreferrer" className={linkClass}>
          {label}
        </a>
      ),
    );
    last = match.index + whole.length;
  }
  parts.push(text.slice(last));
  return parts;
}

/**
 * O pouco de Markdown que um texto legal nosso usa: título (`#`), seção (`###`), lista (`-`) e parágrafo.
 * Só para texto escrito no código: nada de conteúdo de pessoa passa por aqui.
 */
export function LegalText({ source }: { source: string }) {
  return source.split("\n\n").map((block, index) => {
    if (block.startsWith("### ")) {
      return (
        <h2 key={index} className="mt-10 text-xl leading-7 font-semibold tracking-[-0.01em]">
          {block.slice(4)}
        </h2>
      );
    }
    if (block.startsWith("# ")) {
      return (
        <h1 key={index} className="text-[32px] leading-[38px] font-semibold tracking-[-0.022em]">
          {block.slice(2)}
        </h1>
      );
    }
    if (block.startsWith("- ")) {
      return (
        <ul key={index} className="mt-3 flex list-disc flex-col gap-2 pl-5">
          {block.split("\n").map((item) => (
            <li key={item}>{inline(item.slice(2))}</li>
          ))}
        </ul>
      );
    }
    return (
      <p key={index} className="mt-3">
        {inline(block)}
      </p>
    );
  });
}
