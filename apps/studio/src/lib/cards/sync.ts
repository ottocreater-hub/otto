/**
 * Gravação desta aba contra a releitura da lista, quando a rede demora. Sem isso os cartões recém-criados aparecem em
 * dobro e com o aviso falso de "cartões novos".
 */

/** Soma os recém-criados à lista; o que uma releitura já trouxe sai antes, para não aparecer em dobro. */
export function withCreated<T extends { id: string }>(
  prev: readonly T[],
  created: readonly T[],
): T[] {
  const ids = new Set(created.map((c) => c.id));
  return [...prev.filter((c) => !ids.has(c.id)), ...created];
}

/**
 * O que uma releitura aceita muda na tela. A primeira carga soma ao que esta aba já criou (a lista pode ser anterior ao
 * cartão) e não avisa nada; as seguintes trocam a lista e apontam os ids que ela ainda não conhecia. O que esta aba já
 * apagou nunca volta, mesmo que a lista tenha sido lida antes da exclusão.
 */
export function mergeRead<T extends { id: string }>(
  known: ReadonlySet<string>,
  first: boolean,
  read: readonly T[],
  removed: ReadonlySet<string> = new Set(),
) {
  const rows = read.filter((r) => !removed.has(r.id));
  const ids = rows.map((r) => r.id);
  return {
    known: new Set(first ? [...known, ...ids] : ids),
    added: first ? [] : rows.filter((r) => !known.has(r.id)),
    next: (prev: readonly T[]): T[] => (first ? withCreated(rows, prev) : [...rows]),
  };
}

export function createWriteGuard() {
  let open = 0;
  let started = 0;
  return {
    begin() {
      open += 1;
      started += 1;
    },
    end() {
      open -= 1;
    },
    busy: () => open > 0,
    /**
     * Chame ao começar uma leitura. A função devolvida, chamada quando a resposta chega, diz se alguma gravação
     * cruzou com ela: nesse caso a leitura é velha (ou traz o que a aba ainda não sabe que criou) e é descartada.
     */
    read() {
      const before = started;
      // começou com gravação aberta: a lista pode ser anterior a ela, mesmo que chegue depois do fim
      const crossed = open > 0;
      return () => crossed || open > 0 || started !== before;
    },
  };
}
