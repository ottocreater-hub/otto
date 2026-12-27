/** A fila de gravação da página (ver `save-queue.ts`), ligada ao banco. */
import { canHoldLeave } from "@/lib/desktop/leave";
import { getCardsClient } from "./client";
import { CARD_COLUMNS, type ContentCard } from "./model";
import { createSaveQueue } from "./save-queue";

/** Uma gravação presa (rede que não responde) vira falha e volta para a fila. */
const TIMEOUT_MS = 30_000;
/** Quanto a saída da conta espera o texto salvar antes de perguntar. */
const LEAVE_WAIT_MS = 5000;

export const cardSaves = createSaveQueue<ContentCard>({
  async user() {
    const { data, error } = await getCardsClient().auth.getSession();
    if (error) throw error;
    return data.session?.user.id ?? null;
  },
  async read(id) {
    const { data, error } = await getCardsClient()
      .from("content_cards")
      .select(CARD_COLUMNS)
      .eq("id", id)
      .abortSignal(AbortSignal.timeout(TIMEOUT_MS))
      // Quem repete é a fila; repetir aqui só seguraria a próxima tentativa.
      .retry(false)
      .maybeSingle();
    if (error) throw error;
    return data as unknown as ContentCard | null;
  },
  async write(id, patch) {
    const { data, error } = await getCardsClient()
      .from("content_cards")
      .update(patch)
      .eq("id", id)
      .select(CARD_COLUMNS)
      .abortSignal(AbortSignal.timeout(TIMEOUT_MS))
      .single();
    if (error || !data) throw error ?? new Error("não gravou");
    return data as unknown as ContentCard;
  },
});

if (typeof window !== "undefined") {
  window.addEventListener("online", () => cardSaves.retryAll());
  window.addEventListener("beforeunload", (event) => {
    if (!cardSaves.hasUnsaved()) return;
    if (canHoldLeave(navigator.userAgent)) event.preventDefault();
    cardSaves.retryAll();
  });
}

/** Antes de sair da conta: tenta gravar o que falta, sem esperar demais. `false`: ainda há texto. */
export function saveBeforeLogout(): Promise<boolean> {
  if (!cardSaves.hasUnsaved()) return Promise.resolve(true);
  return Promise.race([
    cardSaves.flushAll(),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), LEAVE_WAIT_MS)),
  ]);
}

/**
 * Saída da conta: a fila desta aba some. A das outras abas fica com o texto da pessoa; ela só grava de novo se a
 * mesma conta voltar (outra conta joga fora, ver `sameAccount`).
 */
export function forgetCardSaves() {
  cardSaves.close();
}
