import { stripImageMetadata } from "@otto/shared/image-metadata";
import { sessionWatch } from "@/lib/auth/session-gone";
import { getCardsClient } from "@/lib/cards/client";
import {
  extensionOf,
  failureFromStorage,
  IMAGE_BUCKET,
  IMAGE_URL_TTL_S,
  type CardImage,
  type UploadFailure,
} from "@/lib/cards/card-images";

/**
 * Imagens dos cartões, v0: direto no Storage com a sessão da pessoa (supabase-js), sem tabela e sem API própria.
 * Bucket `card-images` PRIVADO; arquivos em `{user_id}/{card_id}/{arquivo}`; a política do Storage deixa cada
 * pessoa ler, gravar e apagar só na própria pasta. A tela só recebe URLs assinadas (10 min); caminhos ficam aqui.
 * O arquivo sobe sem local, dados da câmera, autor e comentários (`stripImageMetadata`), sem recomprimir.
 */

export type UploadOutcome =
  { ok: true; image: CardImage } | { ok: false; failure: UploadFailure; aborted?: boolean };

const LIST_CONCURRENCY = 5;

type StorageEntry = {
  name: string;
  id: string | null;
  created_at?: string | null;
  metadata?: { size?: number; mimetype?: string } | null;
};

const store = () => getCardsClient().storage.from(IMAGE_BUCKET);

async function userId(): Promise<string | null> {
  const { data } = await getCardsClient().auth.getSession();
  return data.session?.user.id ?? null;
}

/** Sem usuário, o Storage responde `[]` sem erro: isso não vale como "sem fotos". */
async function stillSignedIn(uid: string): Promise<boolean> {
  return !sessionWatch.gone() && (await userId()) === uid;
}

function toImages(cardId: string, entries: StorageEntry[]): CardImage[] {
  return entries
    .filter((e) => e.id !== null && e.name !== ".emptyFolderPlaceholder")
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .map((e, index) => ({
      id: `${cardId}/${e.name}`,
      card_id: cardId,
      mime_type: e.metadata?.mimetype ?? "",
      size_bytes: e.metadata?.size ?? 0,
      is_cover: index === 0,
      position: index,
      created_at: e.created_at ?? "",
    }));
}

async function listCard(uid: string, cardId: string): Promise<CardImage[] | null> {
  const { data, error } = await store().list(`${uid}/${cardId}`, { limit: 100 });
  if (error || !data) return null;
  return toImages(cardId, data as StorageEntry[]);
}

/** Só as imagens de um cartão (1 pedido). `null` se a leitura falhou. */
export async function listCardImages(cardId: string): Promise<CardImage[] | null> {
  const uid = await userId();
  if (!uid) return null;
  const list = await listCard(uid, cardId);
  return (await stillSignedIn(uid)) ? list : null;
}

/** Todas as imagens da pessoa (uma pasta por cartão). `null` se a leitura falhou. */
export async function listImages(): Promise<CardImage[] | null> {
  const uid = await userId();
  if (!uid) return null;
  const { data, error } = await store().list(uid, { limit: 1000 });
  if (error || !data) return null;
  const folders = (data as StorageEntry[]).filter((e) => e.id === null).map((e) => e.name);
  const out: CardImage[] = [];
  let failed = false;
  for (let i = 0; i < folders.length; i += LIST_CONCURRENCY) {
    const part = await Promise.all(
      folders.slice(i, i + LIST_CONCURRENCY).map((f) => listCard(uid, f)),
    );
    for (const list of part) {
      if (list) out.push(...list);
      else failed = true;
    }
  }
  if (failed && (out.length === 0 || sessionWatch.gone())) return null;
  return (await stillSignedIn(uid)) ? out : null;
}

/** URLs assinadas em lote. O que não der para assinar fica de fora. */
export async function signImages(ids: readonly string[]): Promise<Record<string, string>> {
  const uid = await userId();
  if (!uid || ids.length === 0) return {};
  const { data, error } = await store().createSignedUrls(
    ids.map((id) => `${uid}/${id}`),
    IMAGE_URL_TTL_S,
  );
  if (error || !data) return {};
  const out: Record<string, string> = {};
  (data as { signedUrl?: string; error?: unknown }[]).forEach((entry, index) => {
    const id = ids[index];
    if (id && entry.signedUrl && !entry.error) out[id] = entry.signedUrl;
  });
  return out;
}

/** URL assinada que baixa o arquivo em vez de abrir. */
export async function downloadUrl(id: string): Promise<string | null> {
  const uid = await userId();
  if (!uid) return null;
  const { data, error } = await store().createSignedUrl(`${uid}/${id}`, IMAGE_URL_TTL_S, {
    download: true,
  });
  return error || !data ? null : data.signedUrl;
}

export async function uploadImage(
  cardId: string,
  file: File,
  signal: AbortSignal,
): Promise<UploadOutcome> {
  const uid = await userId();
  if (!uid) return { ok: false, failure: { key: "errNetwork", retryable: true } };
  // Se não der para ler e limpar o arquivo, ele não sobe.
  const clean = await file
    .arrayBuffer()
    .then((buffer) => stripImageMetadata(new Uint8Array(buffer)))
    .catch(() => null);
  if (!clean) return { ok: false, failure: { key: "errInvalid", retryable: false } };
  if (signal.aborted)
    return { ok: false, aborted: true, failure: { key: "errNetwork", retryable: true } };
  // O nome começa pela hora do envio: ordenar por nome = ordem de envio (a primeira é a capa).
  const stamp = String(Date.now()).padStart(15, "0");
  const name = `${stamp}-${crypto.randomUUID().slice(0, 8)}.${extensionOf(clean.mime)}`;
  const body = new Blob([clean.bytes], { type: clean.mime });
  const { error } = await store().upload(`${uid}/${cardId}/${name}`, body, {
    contentType: clean.mime,
    upsert: false,
  });
  if (error) {
    const status = (error as { statusCode?: string | number }).statusCode;
    return { ok: false, failure: failureFromStorage(status, error.message) };
  }
  if (signal.aborted) {
    await store().remove([`${uid}/${cardId}/${name}`]);
    return { ok: false, aborted: true, failure: { key: "errNetwork", retryable: true } };
  }
  const now = new Date().toISOString();
  return {
    ok: true,
    image: {
      id: `${cardId}/${name}`,
      card_id: cardId,
      mime_type: clean.mime,
      size_bytes: body.size,
      is_cover: false,
      position: 0,
      created_at: now,
    },
  };
}

export async function removeImages(ids: readonly string[]): Promise<boolean> {
  const uid = await userId();
  if (!uid || ids.length === 0) return false;
  const { error } = await store().remove(ids.map((id) => `${uid}/${id}`));
  return !error;
}

/** Apaga os arquivos de um cartão que acabou de ser excluído. Falha em silêncio. */
export async function removeCardImages(cardId: string): Promise<void> {
  const uid = await userId();
  if (!uid) return;
  const list = await listCard(uid, cardId);
  if (list && list.length > 0) await store().remove(list.map((i) => `${uid}/${i.id}`));
}
