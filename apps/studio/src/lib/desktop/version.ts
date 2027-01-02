/**
 * Versão do aplicativo de computador: comparação, arquivo de cada sistema e o aviso "versão nova".
 * Tudo aqui é puro e roda também no navegador. O que vem do user agent é só aparência: nunca libera nada.
 */
import { desktopVersion } from "@/lib/auth/desktop";
import { desktopPlatform } from "@/lib/desktop/flag";

export const REPO_URL = "https://github.com/ottocreater-hub/otto";

/** Nomes fixos, sem versão: o contrato com o aplicativo (`apps/desktop`). */
export const DOWNLOAD_FILES = {
  macArm: "Otto-mac-arm64.dmg",
  macIntel: "Otto-mac-x64.dmg",
  windows: "Otto-windows-x64.exe",
} as const;

export type DownloadId = keyof typeof DOWNLOAD_FILES;

export function downloadUrl(id: DownloadId): string {
  return `${REPO_URL}/releases/latest/download/${DOWNLOAD_FILES[id]}`;
}

export function isOlderVersion(version: string, than: string): boolean {
  const a = version.split(".").map(Number);
  const b = than.split(".").map(Number);
  for (let i = 0; i < 3; i += 1) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff < 0;
  }
  return false;
}

const VERSION = /^\d+\.\d+\.\d+$/;

/** Só a marca `app-vX.Y.Z` é versão do aplicativo. */
export function releaseVersion(tag: unknown): string | null {
  if (typeof tag !== "string" || !tag.startsWith("app-v")) return null;
  const version = tag.slice("app-v".length);
  return VERSION.test(version) ? version : null;
}

/** O que o `GET /desktop/latest` responde. */
export type LatestRelease = { version: string | null; files: DownloadId[] };

export const NO_RELEASE: LatestRelease = { version: null, files: [] };

const isDownloadId = (value: unknown): value is DownloadId =>
  typeof value === "string" && Object.hasOwn(DOWNLOAD_FILES, value);

/** Leitura da resposta no navegador. `null`: resposta estranha, que não muda o que já se sabe. */
export function readLatest(body: unknown): LatestRelease | null {
  const { version, files } = (body ?? {}) as { version?: unknown; files?: unknown };
  if (!Array.isArray(files)) return null;
  if (version === null) return NO_RELEASE;
  if (typeof version !== "string" || !VERSION.test(version)) return null;
  return { version, files: files.filter(isDownloadId) };
}

/** Primeira versão do aplicativo que recebe o aviso dentro do Otto. Antes dela vale a caixa do sistema. */
export const UPDATE_NOTICE_VERSION = "0.4.0";

/** Aplicativo que mostra o aviso: 0.4.0 ou mais, no Mac ou no Windows. */
export function showsUpdates(userAgent: string): boolean {
  const version = desktopVersion(userAgent);
  if (version === null || desktopPlatform(userAgent) === null) return false;
  return !isOlderVersion(version, UPDATE_NOTICE_VERSION);
}

/** O processador que o aplicativo anuncia: todo Mac se diz "Intel" no resto do user agent. */
export function desktopArch(userAgent: string): "arm64" | "x64" | null {
  const arch = /\bOttoArch\/(arm64|x64)\b/.exec(userAgent)?.[1];
  return arch === "arm64" || arch === "x64" ? arch : null;
}

export type Update = { version: string; file: DownloadId; mac: boolean };

/** Há versão mais nova, com arquivo para este computador? */
export function updateFor(userAgent: string, latest: LatestRelease): Update | null {
  const current = desktopVersion(userAgent);
  const { version, files } = latest;
  if (!showsUpdates(userAgent) || current === null || version === null) return null;
  if (!isOlderVersion(current, version)) return null;
  const mac = desktopPlatform(userAgent) === "mac";
  const arch = desktopArch(userAgent);
  // No Windows só existe o instalador de 64 bits. No Mac, sem saber o processador, não dá para escolher.
  const file = !mac ? "windows" : arch === "arm64" ? "macArm" : arch === "x64" ? "macIntel" : null;
  return file && files.includes(file) ? { version, file, mac } : null;
}

/** Quanto o "fechar" esconde uma versão neste aparelho. */
export const LATER_MS = 7 * 24 * 60 * 60 * 1000;

export type Later = { version: string; at: number };

export function readLater(raw: string | null): Later | null {
  try {
    const { version, at } = JSON.parse(raw ?? "null") as { version?: unknown; at?: unknown };
    if (typeof version !== "string" || !VERSION.test(version)) return null;
    return typeof at === "number" && Number.isFinite(at) ? { version, at } : null;
  } catch {
    return null;
  }
}

/** Fechada há menos de 7 dias. Uma versão ainda mais nova aparece na hora. */
export function isPutOff(later: Later | null, version: string, now: number): boolean {
  if (!later || isOlderVersion(later.version, version)) return false;
  return now - later.at < LATER_MS;
}

export const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
export const CHECK_ON_RETURN_MS = 60 * 60 * 1000;

/**
 * Quando perguntar: ao abrir, a cada 6 horas e quando a janela volta (a aparecer ou a ganhar o foco), se a
 * última pergunta tem mais de 1 hora. Cobre o app aberto por dias e o computador que dormiu.
 */
export function watchRelease(
  load: () => void,
  doc: Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">,
  win: Pick<Window, "addEventListener" | "removeEventListener">,
): () => void {
  let last = 0;
  const run = () => {
    last = Date.now();
    load();
  };
  const back = () => {
    if (doc.visibilityState === "visible" && Date.now() - last > CHECK_ON_RETURN_MS) run();
  };
  run();
  const timer = setInterval(run, CHECK_EVERY_MS);
  doc.addEventListener("visibilitychange", back);
  win.addEventListener("focus", back);
  return () => {
    clearInterval(timer);
    doc.removeEventListener("visibilitychange", back);
    win.removeEventListener("focus", back);
  };
}
