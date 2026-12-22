import type { ContentCard } from "@/lib/cards/model";

/** Quantos cartões a busca mostra: com texto digitado e sem nada digitado (os mexidos por último). */
export const CARD_LIMIT = 8;
export const RECENT_LIMIT = 5;

export type SearchOption = { id: string; label: string };

/** Sem acento e sem diferença de maiúsculas: "edicao" acha "Edição". */
export function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

function terms(query: string): string[] {
  return normalize(query).split(/\s+/).filter(Boolean);
}

const hasAll = (haystack: string, wanted: readonly string[]) =>
  wanted.every((term) => haystack.includes(term));

/**
 * Cartões que têm todas as palavras digitadas. Primeiro os de título que começa com o texto, depois os
 * com as palavras no título e, por último, os que só batem no gancho, roteiro, legenda ou notas.
 * Empate: o mexido por último vem antes.
 */
export function searchCards(cards: readonly ContentCard[], query: string): ContentCard[] {
  const wanted = terms(query);
  const recentFirst = [...cards].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  if (wanted.length === 0) return recentFirst.slice(0, RECENT_LIMIT);
  const phrase = wanted.join(" ");
  const ranked: { card: ContentCard; rank: number }[] = [];
  for (const card of recentFirst) {
    const title = normalize(card.title);
    if (title.startsWith(phrase)) ranked.push({ card, rank: 0 });
    else if (hasAll(title, wanted)) ranked.push({ card, rank: 1 });
    else {
      const body = normalize(
        [card.title, card.hook, card.script, card.caption, card.notes].join(" "),
      );
      if (hasAll(body, wanted)) ranked.push({ card, rank: 2 });
    }
  }
  // `sort` é estável: dentro do mesmo grupo fica a ordem por data de edição.
  return ranked
    .sort((a, b) => a.rank - b.rank)
    .slice(0, CARD_LIMIT)
    .map((r) => r.card);
}

export function filterOptions<T extends SearchOption>(options: readonly T[], query: string): T[] {
  const wanted = terms(query);
  return options.filter((o) => hasAll(normalize(o.label), wanted));
}

/** Os grupos da busca. `createTitle` só existe quando nada foi encontrado. */
export function searchResults<A extends SearchOption, P extends SearchOption>({
  query,
  cards,
  actions,
  pages,
}: {
  query: string;
  cards: readonly ContentCard[];
  actions: readonly A[];
  pages: readonly P[];
}) {
  const found = {
    cards: searchCards(cards, query),
    actions: filterOptions(actions, query),
    pages: filterOptions(pages, query),
  };
  const typed = query.trim();
  const nothing = found.cards.length + found.actions.length + found.pages.length === 0;
  return { ...found, createTitle: nothing && typed !== "" ? typed : null };
}

/** Setas: passa do fim para o começo e vice-versa. */
export function moveIndex(current: number, delta: number, length: number): number {
  if (length === 0) return 0;
  return (((current + delta) % length) + length) % length;
}

/** ⌘K no Mac, Ctrl K no resto (no Mac, Ctrl K apaga até o fim da linha nos campos de texto). */
export function isSearchShortcut(
  event: { key: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean; shiftKey: boolean },
  mac: boolean,
): boolean {
  if (event.key.toLowerCase() !== "k" || event.altKey || event.shiftKey) return false;
  return mac ? event.metaKey : event.ctrlKey || event.metaKey;
}
