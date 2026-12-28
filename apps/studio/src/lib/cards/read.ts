/**
 * A releitura da lista contra o que ainda não salvou. Vale para a checagem periódica e para o `reload`: a lista vem do
 * banco, mas o texto que está na fila continua por cima dela e um conflito parado continua esperando a pessoa.
 */
import type { CardFields } from "./model";
import type { CardSave, SaveQueue } from "./save-queue";
import type { createWriteGuard } from "./sync";

/** O que a tela mostra: a linha do banco com o que ainda não salvou por cima. */
export function withUnsaved<Row extends { id: string }>(
  rows: readonly Row[],
  saves: ReadonlyMap<string, CardSave>,
): Row[] {
  return rows.map((row) => {
    const unsaved = saves.get(row.id)?.unsaved;
    return unsaved && Object.keys(unsaved).length > 0 ? { ...row, ...unsaved } : row;
  });
}

/** Lê a lista. Devolve o que leu (`null` se falhar), mesmo quando a leitura é velha e não entra na tela. */
export async function readCards<Row extends CardFields & { id: string }>({
  select,
  queue,
  writes,
  loaded,
  apply,
}: {
  select: () => Promise<Row[] | null>;
  queue: Pick<SaveQueue<Row>, "epoch" | "observe">;
  writes: Pick<ReturnType<typeof createWriteGuard>, "read">;
  /** A primeira carga já entrou? */
  loaded: () => boolean;
  /** Troca a lista da tela. */
  apply: (rows: Row[]) => void;
}): Promise<Row[] | null> {
  const stale = writes.read();
  const epoch = queue.epoch();
  const rows = await select();
  if (!rows) return null;
  // Uma gravação desta aba cruzou com a leitura: descarta, a próxima checagem relê (a gravação zera a assinatura).
  // A primeira carga sempre entra, para a tela não ficar esperando.
  const crossed = epoch !== queue.epoch();
  if (loaded() && (stale() || crossed)) return rows;
  if (!crossed) queue.observe(rows);
  apply(rows);
  return rows;
}
