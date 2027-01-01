/**
 * Sessão encerrada no banco (leva D). O token ainda vale por até 15 minutos, mas o banco responde `28000`: sem
 * reconhecer isso, a tela leria "vazio" ou "não existe" e jogaria texto fora. Este é o único lugar que decide.
 * Também guarda quem tem algo sem salvar. Tudo só na memória da página.
 */
import { SESSION_GONE_CODE } from "./access";

const PROBE = "/rest/v1/rpc/account_access";

/** Uma coisa que a pessoa perderia se a tela trocasse: a fila, um formulário, um envio. */
export type UnsavedWork = {
  pending: () => boolean;
  /** O que dá para copiar. Sem isto (envio de imagem), não há texto. */
  text?: () => string;
};

/** A conta de um token (só para saber se quem voltou é a mesma pessoa; quem valida o token é o banco). */
function accountOf(token: string): string | null {
  try {
    const part = (token.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/");
    const { sub } = JSON.parse(atob(part)) as { sub?: unknown };
    return typeof sub === "string" ? sub : null;
  } catch {
    return null;
  }
}

export function createSessionWatch() {
  /** A conta desta aba, a do primeiro token visto: é dela o que está na tela. Não muda enquanto a página viver. */
  let tabAccount: string | null = null;
  /** O token do pedido mais novo (ou, antes do primeiro, o da sessão). */
  let latest: string | null = null;
  let gone: { token: string } | null = null;
  let otherAccount = false;
  let leaving = false;
  const work = new Set<UnsavedWork>();
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());
  const waiting = () => [...work].filter((item) => item.pending());

  /** O token é, com certeza, de outra conta. O que não dá para ler não conta. */
  function foreign(token: string) {
    const account = accountOf(token);
    return tabAccount !== null && account !== null && account !== tabAccount;
  }

  function mark(token: string) {
    if (leaving) return;
    gone = { token };
    emit();
  }

  return {
    /** Um pedido de dados está saindo com este token. */
    sent(token: string) {
      tabAccount ??= accountOf(token);
      latest = token;
    },
    /** A sessão vista fora de um pedido (evento do Auth). */
    seen(token: string) {
      tabAccount ??= accountOf(token);
      latest ??= token;
    },
    foreign,
    /** O banco disse que a sessão deste token acabou. Resposta atrasada de um token velho não vale. */
    refused(token: string) {
      // Outra conta sem sessão não diz nada sobre a desta aba.
      if (token === latest && !foreign(token)) mark(token);
    },
    /** Resposta boa: outra conta entrou, ou (com outro token da mesma) a sessão voltou. */
    answered(token: string) {
      if (token !== latest) return;
      if (foreign(token)) otherAccount = true;
      else if (gone && token !== gone.token) gone = null;
      else return;
      emit();
    },
    /** O Auth tirou a sessão (ou ela sumiu sem erro de rede). Sem nunca ter havido uma, não é nada. */
    signedOut() {
      if (latest) mark(latest);
    },
    /** A pessoa está saindo da conta nesta aba: nada daqui em diante é "sessão encerrada". */
    leaving() {
      leaving = true;
    },
    gone: () => gone !== null,
    /** Entraram com outra conta: o que está na tela é da anterior. */
    otherAccount: () => otherAccount,
    register(item: UnsavedWork) {
      work.add(item);
      return () => void work.delete(item);
    },
    hasUnsaved: () => waiting().length > 0,
    unsavedText: () =>
      waiting()
        .map((item) => item.text?.().trim() ?? "")
        .filter(Boolean)
        .join("\n\n"),
    /** Sessão encerrada com algo sem salvar: nada pode trocar de tela. */
    hold: () => gone !== null && waiting().length > 0,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

export type SessionWatch = ReturnType<typeof createSessionWatch>;

export const sessionWatch = createSessionWatch();

/** O token da pessoa no pedido; `null` quando ele sai sem usuário (só a chave publishable). */
function userToken(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  publishableKey: string,
) {
  const headers = init?.headers ?? (input instanceof Request ? input.headers : undefined);
  const token = new Headers(headers).get("authorization")?.replace(/^Bearer /i, "") ?? "";
  return token && token !== publishableKey ? token : null;
}

/** A resposta é a de sessão encerrada? Tabela e RPC: 403 com o código. Storage: 500 com o código no texto. */
async function refusedBySession(response: Response, storage: boolean): Promise<boolean> {
  if (response.status !== (storage ? 500 : 403)) return false;
  try {
    const body = (await response.clone().json()) as { code?: unknown; message?: unknown };
    return storage
      ? new RegExp(`code: ${SESSION_GONE_CODE}\\b`).test(String(body.message))
      : body.code === SESSION_GONE_CODE;
  } catch {
    return false;
  }
}

/** O pedido pode gravar? No Storage, listar e assinar endereços são `POST`, mas só leem. */
function writes(input: RequestInfo | URL, init: RequestInit | undefined, url: string): boolean {
  const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  if (method === "GET" || method === "HEAD") return false;
  // `account_access` vai por `POST`, mas só lê.
  if (new URL(url).pathname.endsWith(PROBE)) return false;
  return !/\/storage\/v1\/object\/(list|list-v2|sign)\//.test(url);
}

/** O erro que o banco daria a uma sessão encerrada: a tela já o trata como "não salvou". */
function refusal(storage: boolean): Response {
  const body = storage
    ? {
        statusCode: "500",
        error: "DatabaseError",
        message: `database error, code: ${SESSION_GONE_CODE}`,
      }
    : { code: SESSION_GONE_CODE, message: "session ended", details: null, hint: null };
  return new Response(JSON.stringify(body), {
    status: storage ? 500 : 403,
    headers: { "content-type": "application/json" },
  });
}

/**
 * O `fetch` do cliente de dados: olha as respostas de tabela, RPC e Storage sem mexer nelas. Falha de rede passa
 * direto (lança) e nunca conta como sessão encerrada.
 *
 * Um token de outra conta não grava nada, com ou sem sessão encerrada: o que está na tela é da conta desta aba.
 */
export function watchedFetch(
  watch: SessionWatch,
  publishableKey: string,
  /** Um pedido de dados saiu sem usuário: conferir se a sessão sumiu. */
  onAnonymous: () => void,
  send: typeof fetch = (input, init) => fetch(input, init),
): typeof fetch {
  /** `account_access` só lê (é `GET`) e recusa sessão encerrada mesmo para quem não tem nenhuma linha. */
  async function confirm(url: string, token: string, signal: AbortSignal | null | undefined) {
    const answer = await send(`${url.slice(0, url.search(/\/(rest|storage)\/v1\//))}${PROBE}`, {
      headers: { apikey: publishableKey, authorization: `Bearer ${token}` },
      signal,
    }).catch(() => null);
    if (answer?.ok) watch.answered(token);
  }
  return async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    const storage = url.includes("/storage/v1/");
    if (!storage && !url.includes("/rest/v1/")) return send(input, init);
    const token = userToken(input, init, publishableKey);
    if (!token) {
      onAnonymous();
      return send(input, init);
    }
    watch.sent(token);
    if (watch.foreign(token)) {
      const response = writes(input, init, url) ? refusal(storage) : await send(input, init);
      // Ler uma tabela vazia não prova nada: quem diz se a outra conta está mesmo dentro é o banco.
      // Vale também quando o pedido barrado é o primeiro, para a tela não ficar presa.
      if (!watch.otherAccount()) {
        if (response.ok && new URL(url).pathname.endsWith(PROBE)) watch.answered(token);
        else await confirm(url, token, init?.signal);
      }
      return response;
    }
    const response = await send(input, init);
    if (response.ok) watch.answered(token);
    else if (await refusedBySession(response, storage)) watch.refused(token);
    return response;
  };
}
