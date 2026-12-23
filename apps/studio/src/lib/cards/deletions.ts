/**
 * Exclusões feitas nesta aba. Quem apagou já sabe que o cartão sumiu: se o endereço ainda apontar para ele (ou voltar
 * a apontar, pelo "voltar" do navegador), a tela só fecha, sem avisar que o cartão "não existe mais".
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

/** O endereço aponta para um cartão que esta aba apagou? Então é só fechar, em silêncio. */
export function isGoneHere({
  current,
  cards,
  deletedHere,
}: {
  current: string | null;
  cards: readonly { id: string }[];
  deletedHere: DeletedHere;
}): boolean {
  if (!current) return false;
  // Ainda na lista = a exclusão não terminou (ou falhou): o cartão segue aberto.
  return deletedHere.has(current) && !cards.some((c) => c.id === current);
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
