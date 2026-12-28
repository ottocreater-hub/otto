/**
 * "Salvar como modelo" do cartão. O diálogo desmonta ao fechar e não há lista na tela para a pessoa conferir:
 * sem guardar o envio, salvar de novo depois de fechar sem confirmação criava dois modelos iguais.
 */
import { retrySafeCreate, type RetrySafeTable, type SaveResult } from "./retry-safe";

export function cardTemplateSaver<R extends { id: string }, F>(
  table: RetrySafeTable<R, F>,
  same: (row: R, fields: F) => boolean,
) {
  type Attempt = {
    create: ReturnType<typeof retrySafeCreate<R, F>>;
    running: Promise<SaveResult<R>>;
  };
  /** Pelo que foi enviado, até a pessoa ver que salvou. Só o igual é a mesma tentativa. */
  const kept = new Map<string, Attempt>();

  return {
    /** Um por formulário aberto. */
    form() {
      let create: Attempt["create"] | null = null;

      return {
        async send(fields: F): Promise<SaveResult<R>> {
          const key = JSON.stringify(fields);
          const before = kept.get(key);
          if (before) {
            // Ainda a caminho: espera, senão a releitura não acha a linha e cria outra.
            await before.running.catch(() => null);
            create = before.create;
          }
          if (!create) {
            const rows = await table.list().catch(() => null);
            if (!rows) return { ok: false, reason: "failed" };
            create = retrySafeCreate(
              table,
              rows.map((r) => r.id),
              same,
            );
          }
          const running = create(fields);
          kept.set(key, { create, running });
          return running;
        },
        /** A confirmação apareceu no formulário: daqui em diante, salvar de novo é outro modelo. */
        seen() {
          for (const [key, attempt] of kept) if (attempt.create === create) kept.delete(key);
        },
      };
    },
  };
}
