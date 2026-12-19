import type { Db } from "./db";

/**
 * Upload e remoção de artefatos no bucket privado `scan-artifacts` (caminho `{user_id}/{scan_id}/{arquivo}`).
 * Erros viram `StorageError` sem a mensagem do servidor.
 */

export class StorageError extends Error {
  constructor(operation: string) {
    super(`falha em ${operation}`);
    this.name = "StorageError";
  }
}

export interface ArtifactStorage {
  uploadPng(path: string, bytes: Uint8Array): Promise<void>;
  /** Apaga os objetos listados e tudo que sobrou sob `{user_id}/{scan_id}/` (upload sem linha no banco). */
  removeAll(prefix: string, paths: readonly string[]): Promise<void>;
  remove(paths: readonly string[]): Promise<void>;
}

export function createArtifactStorage(db: Db, bucket: string): ArtifactStorage {
  const store = db.storage.from(bucket);
  return {
    async uploadPng(path, bytes) {
      const { error } = await store.upload(path, bytes, {
        contentType: "image/png",
        upsert: false,
        cacheControl: "3600",
      });
      if (error) throw new StorageError("upload do artefato");
    },

    async remove(paths) {
      if (paths.length === 0) return;
      const { error } = await store.remove([...paths]);
      if (error) throw new StorageError("remoção do artefato");
    },

    async removeAll(prefix, paths) {
      const { data, error } = await store.list(prefix, { limit: 100 });
      if (error) throw new StorageError("listagem do artefato");
      const found = (data ?? []).map((object) => `${prefix}/${object.name}`);
      await this.remove([...new Set([...paths, ...found])]);
    },
  };
}
