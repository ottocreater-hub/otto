/**
 * Registro de negações (plano 7.4 D-5): uma linha JSON `{ ts, host, port, reason }` por negação.
 * Nunca grava path, query, cabeçalhos nem corpo. O orchestrator só marca `blocked_by_policy`
 * se encontrar aqui uma negação correspondente.
 */
import { promises as fs } from "node:fs";
import { dirname } from "node:path";

export interface DenialEntry {
  host: string;
  port: number;
  reason: string;
}

export interface DenialLog {
  record(entry: DenialEntry): Promise<void>;
}

const MAX_HOST_LENGTH = 255;

/** Só caracteres que um host válido pode ter; o resto vira `?` (sem quebra de linha no arquivo). */
export function sanitizeHostForLog(host: string): string {
  return host
    .slice(0, MAX_HOST_LENGTH)
    .toLowerCase()
    .replace(/[^a-z0-9._:\-[\]]/g, "?");
}

export function formatDenialLine(entry: DenialEntry, now: Date = new Date()): string {
  return JSON.stringify({
    ts: now.toISOString(),
    host: sanitizeHostForLog(entry.host),
    port: Number.isInteger(entry.port) ? entry.port : 0,
    reason: entry.reason.slice(0, 64),
  });
}

export interface FileDenialLogOptions {
  /** Passou disso, o arquivo vira `<arquivo>.1` (o `.1` anterior é descartado) e recomeça. */
  maxBytes?: number;
}

export const DEFAULT_DENIAL_LOG_MAX_BYTES = 5 * 1024 * 1024;

export function createFileDenialLog(
  path: string,
  onError: (message: string) => void,
  options: FileDenialLogOptions = {},
): DenialLog {
  const maxBytes = options.maxBytes ?? DEFAULT_DENIAL_LOG_MAX_BYTES;
  let ready: Promise<void> | undefined;
  /** Tamanho conhecido do arquivo; `undefined` até a primeira gravação (ou depois de um erro). */
  let size: number | undefined;
  /** Gravações em fila: a rotação não pode ficar entre dois `append` concorrentes. */
  let queue: Promise<void> = Promise.resolve();

  async function currentSize(): Promise<number> {
    try {
      return (await fs.stat(path)).size;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return 0;
      throw error;
    }
  }

  async function write(line: string): Promise<void> {
    try {
      ready ??= fs.mkdir(dirname(path), { recursive: true }).then(() => undefined);
      await ready;
      const bytes = Buffer.byteLength(line, "utf8");
      size ??= await currentSize();
      if (size > 0 && size + bytes > maxBytes) {
        await fs.rename(path, `${path}.1`);
        size = 0;
      }
      await fs.appendFile(path, line, { encoding: "utf8", mode: 0o644 });
      size += bytes;
    } catch {
      // Falhou ao gravar: a negação continua valendo; o orchestrator verá "sem registro" e tratará como inconclusivo.
      ready = undefined;
      size = undefined;
      onError("falha ao gravar o registro de negações");
    }
  }

  return {
    record(entry) {
      const line = `${formatDenialLine(entry)}\n`;
      const task = queue.then(() => write(line));
      queue = task;
      return task;
    },
  };
}
