import { promises as fs } from "node:fs";

/**
 * Leitura do registro de negações do egress-proxy (plano 7.4 D-5), montado SÓ LEITURA no orchestrator.
 * O orchestrator só marca `blocked_by_policy` se achar aqui uma negação de host+porta feita durante o scan.
 * Sem registro (ou arquivo ilegível) o resultado é `inconclusive` sem a flag: nunca se presume.
 */

export interface DenialRecord {
  readonly ts: number;
  readonly host: string;
  readonly port: number;
  readonly reason: string;
}

/** Só as últimas linhas importam (o arquivo tem teto e roda para `.1`). */
const MAX_READ_BYTES = 2 * 1024 * 1024;
/** Folga para pequenas diferenças de relógio entre containers. */
const CLOCK_SLACK_MS = 2_000;

interface TailRead {
  /** O arquivo existe (mesmo vazio). */
  readonly exists: boolean;
  /** Só leu o fim do arquivo: o começo (e a linha mais antiga) não foi visto. */
  readonly truncated: boolean;
  /** Erro diferente de "não existe": não dá para afirmar nada sobre o conteúdo. */
  readonly unreadable: boolean;
  readonly text: string;
}

async function readTail(path: string): Promise<TailRead> {
  let handle: fs.FileHandle | undefined;
  try {
    handle = await fs.open(path, "r");
    const { size } = await handle.stat();
    const length = Math.min(size, MAX_READ_BYTES);
    if (length === 0) return { exists: true, truncated: false, unreadable: false, text: "" };
    const buffer = Buffer.alloc(length);
    await handle.read(buffer, 0, length, size - length);
    const text = buffer.toString("utf8");
    const truncated = size > length;
    // Se cortou no meio do arquivo, a primeira linha pode estar partida.
    return {
      exists: true,
      truncated,
      unreadable: false,
      text: truncated ? text.slice(text.indexOf("\n") + 1) : text,
    };
  } catch (error) {
    const missing = (error as NodeJS.ErrnoException).code === "ENOENT";
    return { exists: false, truncated: false, unreadable: !missing, text: "" };
  } finally {
    await handle?.close().catch(() => undefined);
  }
}

/** `ts` da primeira linha válida (a mais antiga, o arquivo só cresce por append). */
function oldestTimestamp(text: string): number | null {
  for (const line of text.split("\n")) {
    if (line === "") continue;
    try {
      const value = JSON.parse(line) as Record<string, unknown>;
      const ts = typeof value["ts"] === "string" ? Date.parse(value["ts"]) : Number.NaN;
      if (!Number.isNaN(ts)) return ts;
    } catch {
      // linha partida: tenta a próxima
    }
  }
  return null;
}

export function parseDenialLines(text: string, sinceMs: number): DenialRecord[] {
  const out: DenialRecord[] = [];
  for (const line of text.split("\n")) {
    if (line === "") continue;
    try {
      const value = JSON.parse(line) as Record<string, unknown>;
      const ts = typeof value["ts"] === "string" ? Date.parse(value["ts"]) : Number.NaN;
      const host = value["host"];
      const port = value["port"];
      const reason = value["reason"];
      if (
        Number.isNaN(ts) ||
        typeof host !== "string" ||
        typeof port !== "number" ||
        typeof reason !== "string"
      ) {
        continue;
      }
      if (ts >= sinceMs - CLOCK_SLACK_MS) {
        out.push({ ts, host: host.toLowerCase(), port, reason });
      }
    } catch {
      // linha partida ou lixo: ignora
    }
  }
  return out;
}

export interface DenialLog {
  readonly records: DenialRecord[];
  /**
   * `false` quando não dá para garantir que o registro cobre o scan inteiro (plano 7.15): houve rotação que pode ter
   * descartado negações, ou o arquivo não pôde ser lido. A falta de uma linha então não prova nada.
   */
  readonly complete: boolean;
}

/**
 * Negações registradas desde `sinceMs` (arquivo atual e `.1`). Regra do plano 7.15:
 * - Existe `.1` e a linha mais antiga do `.1` é mais nova (ou o `.1` não tem nenhuma linha legível) que o início do
 *   scan ⇒ rotações já descartaram registros que podiam pertencer ao scan ⇒ `complete: false`.
 * - Sem `.1` não houve rotação: o arquivo atual tem tudo desde que o proxy começou, então a falta de linha é informação.
 * - Arquivo ilegível ou lido só pelo fim e sem linha mais antiga que o scan ⇒ `complete: false`.
 */
export async function readDenialLog(path: string, sinceMs: number): Promise<DenialLog> {
  const [previous, current] = await Promise.all([readTail(`${path}.1`), readTail(path)]);
  const records = [
    ...parseDenialLines(previous.text, sinceMs),
    ...parseDenialLines(current.text, sinceMs),
  ];
  if (previous.unreadable || current.unreadable) return { records, complete: false };

  const oldestFile = previous.exists ? previous : current;
  const oldest = oldestTimestamp(oldestFile.text);
  // Só com rotação (ou leitura parcial do fim) a linha mais antiga precisa provar que cobre o início do scan.
  const needsProof = previous.exists || oldestFile.truncated;
  const complete = !needsProof || (oldest !== null && oldest <= sinceMs);
  return { records, complete };
}

/** Atalho: só as negações (o contrato antigo, usado pelos testes e por quem não precisa de `complete`). */
export async function readDenials(path: string, sinceMs: number): Promise<DenialRecord[]> {
  return (await readDenialLog(path, sinceMs)).records;
}

/** Host em minúsculas e sem colchetes/ponto final, como o proxy registra. */
export function normalizeHost(host: string): string {
  return host
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .replace(/\.$/, "");
}

export function hasDenial(denials: readonly DenialRecord[], host: string, port: number): boolean {
  const wanted = normalizeHost(host);
  return denials.some((d) => normalizeHost(d.host) === wanted && d.port === port);
}
