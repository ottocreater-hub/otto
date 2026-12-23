import { RELEASES_REPO } from "./config";

export const LATEST_RELEASE_API = `https://api.github.com/repos/${RELEASES_REPO}/releases/latest`;

/** Os três nomes fixos que a esteira publica e a página inicial do site usa. */
export function assetName(platform: NodeJS.Platform, arch: string): string | null {
  if (platform === "darwin" && arch === "arm64") return "Otto-mac-arm64.dmg";
  if (platform === "darwin" && arch === "x64") return "Otto-mac-x64.dmg";
  if (platform === "win32" && arch === "x64") return "Otto-windows-x64.exe";
  return null;
}

export const downloadUrl = (asset: string) =>
  `https://github.com/${RELEASES_REPO}/releases/latest/download/${asset}`;

function parseVersion(value: string): number[] | null {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(value);
  return match ? match.slice(1).map(Number) : null;
}

/** Versão da marca `app-vX.Y.Z`, se for mais nova que `current`. */
export function newerVersion(release: unknown, current: string): string | null {
  if (typeof release !== "object" || release === null) return null;
  const tag = (release as { tag_name?: unknown }).tag_name;
  if (typeof tag !== "string" || !tag.startsWith("app-v")) return null;
  const version = tag.slice("app-v".length);
  const next = parseVersion(version);
  const now = parseVersion(current);
  if (!next || !now) return null;
  for (let i = 0; i < 3; i++) {
    if (next[i] !== now[i]) return next[i]! > now[i]! ? version : null;
  }
  return null;
}

/** Sem internet, sem versão publicada ou resposta estranha: fica quieto. */
export async function findNewerVersion(
  current: string,
  fetchImpl: (url: string, init: RequestInit) => Promise<Response>,
): Promise<string | null> {
  try {
    const response = await fetchImpl(LATEST_RELEASE_API, {
      headers: { Accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(10_000),
    });
    return response.ok ? newerVersion(await response.json(), current) : null;
  } catch {
    return null;
  }
}
