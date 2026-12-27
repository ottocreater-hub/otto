/**
 * Uma gravação que falhou: o que volta para a fila e o que o servidor ainda tem nesses campos. Só entra o campo que
 * continua na tela como foi enviado; se a pessoa já escreveu por cima, vale o mais novo.
 */
export function requeue<T extends object>(
  patch: Partial<T>,
  pending: Partial<T>,
  draft: T,
  saved: T,
): { again: Partial<T>; base: Partial<T> } {
  const again: Partial<T> = {};
  const base: Partial<T> = {};
  for (const key of Object.keys(patch) as (keyof T)[]) {
    if (key in pending) base[key] = saved[key];
    else if (Object.is(draft[key], patch[key])) {
      again[key] = patch[key];
      base[key] = saved[key];
    }
  }
  return { again, base };
}
