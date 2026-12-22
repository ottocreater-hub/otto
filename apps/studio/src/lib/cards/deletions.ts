/**
 * Exclusões feitas nesta aba. Entre o cartão sair da lista e a URL deixar de apontar para ele, o sumiço é esperado:
 * não é caso de avisar que o cartão "não existe mais".
 */
export type DeletedHere = ReadonlySet<string>;

export function addDeleted(deleted: DeletedHere, id: string): DeletedHere {
  return new Set(deleted).add(id);
}

/** A exclusão falhou: o cartão continua sendo um cartão comum. */
export function dropDeleted(deleted: DeletedHere, id: string): DeletedHere {
  const next = new Set(deleted);
  next.delete(id);
  return next;
}

/** A URL mudou: só continua esperado o que ela ainda mostra. Abrir o endereço depois volta a avisar. */
export function keepDeleted(deleted: DeletedHere, current: string | null): DeletedHere {
  const next = new Set([...deleted].filter((id) => id === current));
  return next.size === deleted.size ? deleted : next;
}

/** O endereço aponta para um cartão que não existe (ou foi apagado em outro lugar)? */
export function shouldWarnMissing({
  current,
  cards,
  ready,
  deletedHere,
}: {
  current: string | null;
  cards: readonly { id: string }[];
  ready: boolean;
  deletedHere: DeletedHere;
}): boolean {
  if (!current || current === "new" || !ready) return false;
  return !deletedHere.has(current) && !cards.some((c) => c.id === current);
}
