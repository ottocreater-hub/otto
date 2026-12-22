import "server-only";
import { cacheLife, unstable_cache } from "next/cache";

export const REPO_URL = "https://github.com/ottocreater-hub/otto";
const API_URL = "https://api.github.com/repos/ottocreater-hub/otto";
const TIMEOUT_MS = 2500;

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

export type GithubInfo = {
  /** `null`: sem número para mostrar (zero estrelas ou o GitHub não respondeu). */
  stars: number | null;
  /** Arquivos que existem de fato na última versão publicada. Vazio: nada para baixar. */
  files: DownloadId[];
};

/**
 * Lê um endereço do GitHub. Falha (rede, limite, erro, demora) vira exceção: quem guarda o resultado
 * no cache precisa saber que não houve resposta, para não trocar um valor bom por um vazio.
 */
async function getJson(url: string, fetcher: typeof fetch, timeoutMs: number): Promise<unknown> {
  const response = await fetcher(url, {
    headers: { accept: "application/vnd.github+json", "user-agent": "otto-landing" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  // 404 é resposta: não existe versão publicada.
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`GitHub respondeu ${response.status}`);
  return response.json();
}

function parseStars(body: unknown): number | null {
  const stars = (body as { stargazers_count?: unknown } | null)?.stargazers_count;
  return typeof stars === "number" && Number.isInteger(stars) && stars > 0 ? stars : null;
}

function parseFiles(body: unknown): DownloadId[] {
  const assets = (body as { assets?: unknown } | null)?.assets;
  if (!Array.isArray(assets)) return [];
  // `state` é `uploaded` só quando o envio terminou; antes disso o link ainda dá erro.
  const names = new Set(
    assets
      .filter((asset) => asset?.state === "uploaded")
      .map((asset) => (asset as { name?: unknown }).name),
  );
  return (Object.keys(DOWNLOAD_FILES) as DownloadId[]).filter((id) =>
    names.has(DOWNLOAD_FILES[id]),
  );
}

export async function fetchStars(
  fetcher: typeof fetch = fetch,
  timeoutMs = TIMEOUT_MS,
): Promise<number | null> {
  return parseStars(await getJson(API_URL, fetcher, timeoutMs));
}

export async function fetchFiles(
  fetcher: typeof fetch = fetch,
  timeoutMs = TIMEOUT_MS,
): Promise<DownloadId[]> {
  return parseFiles(await getJson(`${API_URL}/releases/latest`, fetcher, timeoutMs));
}

/**
 * Só em `next dev`: deixa ver a landing como ficará com estrelas e versão publicada.
 * `OTTO_DEV_GITHUB_STARS=128` e `OTTO_DEV_GITHUB_RELEASE=1`. No build de produção
 * `NODE_ENV` é `production` e as duas são ignoradas.
 */
export function devGithubInfo(env: Record<string, string | undefined>): GithubInfo | null {
  if (env.NODE_ENV !== "development") return null;
  const { OTTO_DEV_GITHUB_STARS: stars, OTTO_DEV_GITHUB_RELEASE: release } = env;
  if (!stars && !release) return null;
  return {
    stars: parseStars({ stargazers_count: Number(stars) }),
    files: release === "1" ? (Object.keys(DOWNLOAD_FILES) as DownloadId[]) : [],
  };
}

/*
 * O último resultado bom fica no cache de dados do Next (`unstable_cache`), que é gravado fora da memória
 * e é o mesmo para todas as instâncias. Se a nova consulta falhar, o Next mantém e devolve o valor antigo.
 * `use cache` sozinho não serve: guarda na memória de cada instância, e um resultado vazio apagaria o bom.
 * Estrelas e versão são guardadas separadas: a falha de uma não apaga a outra.
 */
const DATA_REVALIDATE_SECONDS = 300;
const lastStars = unstable_cache(() => fetchStars(), ["otto-github-stars"], {
  revalidate: DATA_REVALIDATE_SECONDS,
});
const lastFiles = unstable_cache(() => fetchFiles(), ["otto-github-files"], {
  revalidate: DATA_REVALIDATE_SECONDS,
});

async function cachedGithubInfo(): Promise<GithubInfo> {
  "use cache";
  const [stars, files] = await Promise.allSettled([lastStars(), lastFiles()]);
  // Só falha aqui quem nunca teve resposta boa (por exemplo, o primeiro build com o GitHub fora do ar).
  const answered = stars.status === "fulfilled" && files.status === "fulfilled";
  // Uma hora quando há resposta; cinco minutos quando não há. `expire` longo: a página velha continua
  // sendo servida enquanto a nova consulta roda por trás.
  cacheLife({ stale: 300, revalidate: answered ? 3600 : 300, expire: 604_800 });
  return {
    stars: stars.status === "fulfilled" ? stars.value : null,
    files: files.status === "fulfilled" ? files.value : [],
  };
}

export async function getGithubInfo(): Promise<GithubInfo> {
  return devGithubInfo(process.env) ?? cachedGithubInfo();
}
