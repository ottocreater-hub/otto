/** Único lugar com os endereços do aplicativo. */
export const PRODUCTION_URL = "https://useotto.vercel.app";
/** Armazenamento das imagens dos cards (URLs assinadas para baixar). */
export const PRODUCTION_STORAGE_ORIGIN = "https://mrjlgelcwwsdtkzbcohx.supabase.co";
/**
 * Nome do app para o Windows, que liga o aviso do sistema ao atalho criado pelo instalador.
 * Tem de ser igual ao `appId` de `electron-builder.config.cjs`.
 */
export const APP_ID = "app.useotto.desktop";
/** Onde as versões do aplicativo são publicadas. */
export const RELEASES_REPO = "ottocreater-hub/otto";
/** Tela em que o aplicativo entra. Sem sessão, o próprio site leva ao login. */
export const START_PATH = "/today";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const LOCAL_STORAGE_ORIGINS = ["http://127.0.0.1:54321", "http://localhost:54321"];

export interface AppConfig {
  appOrigin: string;
  startUrl: string;
  storageOrigins: string[];
}

/**
 * `override` vem de OTTO_APP_URL e serve só para testar no próprio computador: qualquer endereço
 * que não seja local é ignorado, para uma variável de ambiente não trocar o site do aplicativo.
 */
export function resolveConfig(override?: string): AppConfig {
  const local = parseLoopback(override);
  const appOrigin = local ?? PRODUCTION_URL;
  return {
    appOrigin,
    startUrl: `${appOrigin}${START_PATH}`,
    storageOrigins: local ? LOCAL_STORAGE_ORIGINS : [PRODUCTION_STORAGE_ORIGIN],
  };
}

function parseLoopback(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    const web = url.protocol === "http:" || url.protocol === "https:";
    return web && LOOPBACK_HOSTS.has(url.hostname) ? url.origin : null;
  } catch {
    return null;
  }
}
