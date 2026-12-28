/**
 * Criação que não duplica quando a resposta se perde. O banco não aceita id vindo do navegador, então a saída é
 * reler: uma linha que não existia quando o formulário abriu e tem o que foi enviado é a que já chegou.
 */

/** `unconfirmed`: não deu para saber se chegou (nem a releitura respondeu). */
export type SaveResult<R> =
  { ok: true; row: R } | { ok: false; reason: "limit" | "failed" | "unconfirmed" };

export type RetrySafeTable<R, F> = {
  list: () => Promise<R[] | null>;
  insert: (fields: F) => Promise<SaveResult<R>>;
  update: (id: string, fields: F) => Promise<SaveResult<R>>;
};

/** Resposta que chega com o formulário já fechado: só acerta a lista, sem fechar nem escrever nada. */
export function settleClosed<R>(
  result: SaveResult<R>,
  saved: (row: R) => void,
  unconfirmed: () => void,
): void {
  if (result.ok) saved(result.row);
  else if (result.reason === "unconfirmed") unconfirmed();
}

/**
 * Um por formulário aberto. `known`: ids que já existiam. `same`: a linha tem exatamente estes campos?
 * `unsure()`: a última tentativa ficou sem confirmação, então a lista da tela pode estar sem o que foi salvo.
 */
export function retrySafeCreate<R extends { id: string }, F>(
  table: RetrySafeTable<R, F>,
  known: Iterable<string>,
  same: (row: R, fields: F) => boolean,
): ((fields: F) => Promise<SaveResult<R>>) & { unsure: () => boolean } {
  const before = new Set(known);
  const sent: F[] = [];
  const landed = (rows: R[]) =>
    rows.find((row) => !before.has(row.id) && sent.some((fields) => same(row, fields)));
  const unconfirmed = { ok: false, reason: "unconfirmed" } as const;

  let unsure = false;
  const save = async (fields: F): Promise<SaveResult<R>> => {
    if (sent.length > 0) {
      const rows = await table.list();
      if (!rows) return unconfirmed;
      const row = landed(rows);
      // chegou antes e a pessoa mexeu no texto depois: atualiza a mesma linha, sem criar outra
      if (row) return same(row, fields) ? { ok: true, row } : table.update(row.id, fields);
    }
    sent.push(fields);
    const result = await table.insert(fields);
    if (result.ok || result.reason === "limit") return result;
    const rows = await table.list();
    if (!rows) return unconfirmed;
    const row = landed(rows);
    return row ? { ok: true, row } : result;
  };

  return Object.assign(
    async (fields: F) => {
      const result = await save(fields);
      unsure = !result.ok && result.reason === "unconfirmed";
      return result;
    },
    { unsure: () => unsure },
  );
}
