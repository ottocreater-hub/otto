import "server-only";
import { cacheLife, unstable_cache } from "next/cache";
import {
  DOWNLOAD_FILES,
  NO_RELEASE,
  releaseVersion,
  type DownloadId,
  type LatestRelease,
} from "@/lib/desktop/version";

export { DOWNLOAD_FILES, downloadUrl, REPO_URL, type DownloadId } from "@/lib/desktop/version";

const API_URL = "https://api.github.com/repos/ottocreater-hub/otto";
const TIMEOUT_MS = 2500;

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

/** Versão e arquivos saem da mesma resposta: um nunca fala de uma publicação e o outro de outra. */
export async function fetchRelease(
  fetcher: typeof fetch = fetch,
  timeoutMs = TIMEOUT_MS,
): Promise<LatestRelease> {
  const body = await getJson(`${API_URL}/releases/latest`, fetcher, timeoutMs);
  const tag = (body as { tag_name?: unknown } | null)?.tag_name;
  return { version: releaseVersion(tag), files: parseFiles(body) };
}

/**
 * Só em `next dev`: deixa ver a landing como ficará com estrelas e versão publicada.
 * `OTTO_DEV_GITHUB_STARS=128` e `OTTO_DEV_GITHUB_RELEASE=1`. Com um número de versão no lugar do 1
 * (`OTTO_DEV_GITHUB_RELEASE=0.5.0`), o `/desktop/latest` também responde essa versão. No build de produção
 * `NODE_ENV` é `production` e as duas são ignoradas.
 */
export function devGithubInfo(env: Record<string, string | undefined>): GithubInfo | null {
  if (env.NODE_ENV !== "development") return null;
  const { OTTO_DEV_GITHUB_STARS: stars, OTTO_DEV_GITHUB_RELEASE: release } = env;
  if (!stars && !release) return null;
  return {
    stars: parseStars({ stargazers_count: Number(stars) }),
    files: devRelease(release).files,
  };
}

function devRelease(value: string | undefined): LatestRelease {
  const version = releaseVersion(`app-v${value}`);
  if (value !== "1" && version === null) return NO_RELEASE;
  return { version, files: Object.keys(DOWNLOAD_FILES) as DownloadId[] };
}

/*
 * O último resultado bom fica no cache de dados do Next (`unstable_cache`), que é gravado fora da memória
 * e é o mesmo para todas as instâncias. Se a nova consulta falhar, o Next mantém e devolve o valor antigo.
 * `use cache` sozinho não serve: guarda na memória de cada instância, e um resultado vazio apagaria o bom.
 * Estrelas e versão são guardadas separadas: a falha de uma não apaga a outra.
 */
const DATA_REVALIDATE_SECONDS = 300;
const FAILURE_PAUSE_MS = 60_000;

/**
 * Depois de uma falha, espera 1 minuto antes de perguntar de novo: sem isto, com o GitHub fora do ar, cada pedido
 * viraria uma pergunta. Pedidos ao mesmo tempo dividem a mesma pergunta. A falha continua sendo exceção, para o
 * `unstable_cache` manter o último resultado bom. Vale por instância do servidor.
 */
function pauseAfterFailure<T>(ask: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | null = null;
  let failed: { at: number; error: unknown } | null = null;
  return () => {
    if (failed && Date.now() - failed.at < FAILURE_PAUSE_MS) return Promise.reject(failed.error);
    pending ??= ask()
      .catch((error: unknown) => {
        failed = { at: Date.now(), error };
        throw error;
      })
      .finally(() => {
        pending = null;
      });
    return pending;
  };
}

const lastStars = unstable_cache(() => fetchStars(), ["otto-github-stars"], {
  revalidate: DATA_REVALIDATE_SECONDS,
});
// Chave nova quando o formato guardado muda: o cache sobrevive ao deploy.
const releaseUnlessJustFailed = pauseAfterFailure(() => fetchRelease());
const lastRelease = unstable_cache(releaseUnlessJustFailed, ["otto-github-release"], {
  revalidate: DATA_REVALIDATE_SECONDS,
});

async function cachedGithubInfo(): Promise<GithubInfo> {
  "use cache";
  const [stars, release] = await Promise.allSettled([lastStars(), lastRelease()]);
  // Só falha aqui quem nunca teve resposta boa (por exemplo, o primeiro build com o GitHub fora do ar).
  const answered = stars.status === "fulfilled" && release.status === "fulfilled";
  // Uma hora quando há resposta; cinco minutos quando não há. `expire` longo: a página velha continua
  // sendo servida enquanto a nova consulta roda por trás.
  cacheLife({ stale: 300, revalidate: answered ? 3600 : 300, expire: 604_800 });
  return {
    stars: stars.status === "fulfilled" ? stars.value : null,
    files: release.status === "fulfilled" ? release.value.files : [],
  };
}

export async function getGithubInfo(): Promise<GithubInfo> {
  return devGithubInfo(process.env) ?? cachedGithubInfo();
}

/**
 * A última versão publicada, para o `GET /desktop/latest`. Só o cache de 5 minutos: o de `getGithubInfo`
 * pode ficar uma hora atrasado. Marca que não é `app-vX.Y.Z`, ou nenhuma resposta até hoje, vale "nada".
 */
export async function getLatestRelease(): Promise<LatestRelease> {
  const { OTTO_DEV_GITHUB_RELEASE: dev, NODE_ENV } = process.env;
  if (NODE_ENV === "development" && dev) return devRelease(dev);
  const release = await lastRelease().catch(() => NO_RELEASE);
  return release.version === null ? NO_RELEASE : release;
}
