/**
 * Entrar pelo navegador. O aplicativo abre o navegador da pessoa e recebe a volta por um link
 * `otto://`. Qualquer programa ou página pode criar um link desses, então ele só vale se responder
 * a um pedido deste aplicativo (`state`), e o código só serve com o segredo que nunca saiu daqui
 * (`code_verifier`, PKCE). Os dois ficam só na memória do processo principal e nada vai para log.
 */
import { createHash, randomBytes } from "node:crypto";

export const PROTOCOL = "otto";
export const SIGN_IN_TTL_MS = 10 * 60_000;

const CALLBACK_PREFIX = `${PROTOCOL}://auth/callback?`;
/** Botão do site: o aplicativo intercepta a navegação em vez de abrir a página. */
const BUTTON_PATH = "/desktop/login";
/** 32 bytes em base64url, como o site gera. */
const CODE = /^[A-Za-z0-9_-]{43}$/;

// Rotas do site. Ficam juntas aqui porque são o contrato com o `apps/studio`.
const BROWSER_PATH = "/desktop/authorize";
const EXCHANGE_PATH = "/desktop/exchange";
const EXCHANGE_HEADER = "x-otto-desktop";
const EXCHANGE_TIMEOUT_MS = 30_000;

export interface Grant {
  code: string;
  verifier: string;
}

export interface Attempt {
  state: string;
  challenge: string;
  expiresAt: number;
}

/** Guarda no máximo um pedido de entrada por vez. */
export function createSignIn(now: () => number = Date.now) {
  let pending: (Attempt & { verifier: string }) | null = null;
  /** Todo `state` que esta cópia já pediu, mesmo usado, cancelado ou vencido. */
  const issued = new Set<string>();

  const current = () => {
    if (pending && now() >= pending.expiresAt) pending = null;
    return pending;
  };

  return {
    /** Começa um pedido e descarta o anterior, inclusive no "Abrir de novo". */
    begin(): Attempt {
      const verifier = randomBytes(32).toString("base64url");
      const attempt = {
        state: randomBytes(32).toString("base64url"),
        challenge: createHash("sha256").update(verifier).digest("base64url"),
        expiresAt: now() + SIGN_IN_TTL_MS,
      };
      pending = { ...attempt, verifier };
      issued.add(attempt.state);
      return attempt;
    },
    isPending: () => current() !== null,
    /** Volta de um pedido que esta cópia nunca fez (outra cópia, ou antes de reabrir). */
    isForeign(raw: string): boolean {
      const callback = parseCallback(raw);
      return callback !== null && !issued.has(callback.state);
    },
    cancel() {
      pending = null;
    },
    /**
     * Aceita a volta uma única vez. Um link errado não derruba o pedido em andamento, para outra
     * página não conseguir atrapalhar a entrada.
     */
    accept(raw: string): Grant | null {
      const attempt = current();
      const callback = parseCallback(raw);
      if (!attempt || !callback || callback.state !== attempt.state) return null;
      pending = null;
      return { code: callback.code, verifier: attempt.verifier };
    },
  };
}

/** Só o formato exato `otto://auth/callback?code=…&state=…`. */
export function parseCallback(raw: string): { code: string; state: string } | null {
  if (!raw.startsWith(CALLBACK_PREFIX) || raw.includes("#")) return null;
  const params = new URLSearchParams(raw.slice(CALLBACK_PREFIX.length));
  if ([...params.keys()].sort().join() !== "code,state") return null;
  const code = params.get("code") ?? "";
  const state = params.get("state") ?? "";
  return CODE.test(code) && state ? { code, state } : null;
}

/** No Windows o link chega entre os argumentos, em posição que o Electron não garante. */
export function findDeepLink(argv: readonly string[]): string | null {
  return argv.find((arg) => arg.toLowerCase().startsWith(`${PROTOCOL}:`)) ?? null;
}

/** O que uma navegação da janela pede ao aplicativo, se pedir algo. */
export function signInAction(raw: string, appOrigin: string): "start" | "cancel" | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const app = new URL(appOrigin);
  if (url.protocol !== app.protocol || url.origin !== app.origin) return null;
  if (url.pathname !== BUTTON_PATH) return null;
  return url.searchParams.has("cancel") ? "cancel" : "start";
}

export const startLink = (appOrigin: string) => `${appOrigin}${BUTTON_PATH}`;
export const cancelLink = (appOrigin: string) => `${appOrigin}${BUTTON_PATH}?cancel=1`;

/** Endereço aberto no navegador da pessoa. Leva só o `state` e o resumo do segredo. */
export function browserSignInUrl(appOrigin: string, attempt: Attempt): string {
  const url = new URL(BROWSER_PATH, appOrigin);
  url.searchParams.set("state", attempt.state);
  url.searchParams.set("code_challenge", attempt.challenge);
  return url.href;
}

type Fetch = (
  url: string,
  init: RequestInit,
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export type Exchange = { ok: true; email: string | null } | { ok: false; busy: boolean };

/** Só o que parece um e-mail vai para a tela. */
const EMAIL = /^[^\s@\p{C}]{1,64}@[^\s@\p{C}]{1,190}$/u;

/**
 * Entrega código e segredo ao site, com a sessão da janela: a resposta grava os cookies e nenhum
 * token passa pela página ou por endereço.
 */
export async function exchangeCode(
  fetch: Fetch,
  appOrigin: string,
  grant: Grant,
): Promise<Exchange> {
  try {
    const response = await fetch(new URL(EXCHANGE_PATH, appOrigin).href, {
      method: "POST",
      headers: { "content-type": "application/json", [EXCHANGE_HEADER]: "1" },
      body: JSON.stringify({ code: grant.code, code_verifier: grant.verifier }),
      credentials: "include",
      redirect: "error",
      signal: AbortSignal.timeout(EXCHANGE_TIMEOUT_MS),
    });
    if (!response.ok) return { ok: false, busy: response.status === 429 };
    const body = await response.json().catch(() => null);
    const email = (body as { email?: unknown } | null)?.email;
    return { ok: true, email: typeof email === "string" && EMAIL.test(email) ? email : null };
  } catch {
    return { ok: false, busy: false };
  }
}
