/** Login do aplicativo pelo navegador: formatos aceitos e endereços. Sem segredo nenhum aqui. */
import { DESKTOP_AUTHORIZE_PATH, DESKTOP_EXPIRED_PATH, safeNextPath } from "@/lib/auth/paths";

/** Cookie curto com o pedido do aplicativo (o mesmo prazo que o app espera: 10 min). */
export const DESKTOP_NEXT_COOKIE = "otto-desktop-next";

export function desktopCookie() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 10 * 60,
  };
}

/**
 * Segundo cookie, de 1 hora, que guarda só "veio do aplicativo". Sobrando sem o pedido de 10 minutos, o pedido
 * venceu: a pessoa vê isso em vez do quadro. Como o outro, só escolhe destino, nunca libera nada.
 */
export const DESKTOP_SEEN_COOKIE = "otto-desktop-seen";

export function desktopSeenCookie() {
  return { ...desktopCookie(), maxAge: 60 * 60 };
}

const STATE = /^[A-Za-z0-9_-]{16,128}$/;
const CHALLENGE = /^[A-Za-z0-9_-]{43}$/;

export interface DesktopRequest {
  state: string;
  challenge: string;
}

export function parseDesktopRequest(state: unknown, challenge: unknown): DesktopRequest | null {
  if (typeof state !== "string" || !STATE.test(state)) return null;
  if (typeof challenge !== "string" || !CHALLENGE.test(challenge)) return null;
  return { state, challenge };
}

export function desktopAuthorizePath({ state, challenge }: DesktopRequest): string {
  return `${DESKTOP_AUTHORIZE_PATH}?state=${state}&code_challenge=${challenge}`;
}

/** O retorno é fixo no site: nada do endereço pedido entra aqui além do `state`, já validado. */
export function desktopCallbackUrl(code: string, state: string): string {
  return `otto://auth/callback?code=${code}&state=${state}`;
}

/** O valor do cookie só vale se for exatamente a página de autorização. */
export function pendingDesktopPath(value: unknown): string | null {
  const path = safeNextPath(value, "");
  return path.startsWith(`${DESKTOP_AUTHORIZE_PATH}?`) ? path : null;
}

/** Só decide se o botão aparece. Nunca é prova de segurança: qualquer um escreve o user agent. */
export function isDesktopApp(userAgent: string | null): boolean {
  return /\bOttoDesktop\/[0-9]/.test(userAgent ?? "");
}

/** Versão do aplicativo que o user agent anuncia, ou `null` no navegador. Como `isDesktopApp`, só muda texto e aparência. */
export function desktopVersion(userAgent: string | null): string | null {
  return /\bOttoDesktop\/(\d+(?:\.\d+){0,2})/.exec(userAgent ?? "")?.[1] ?? null;
}

/**
 * Para onde ir depois de entrar. `asked` é o `next` do endereço ou do formulário; `pending`, o pedido do aplicativo
 * ainda no prazo. Um `next` para o aplicativo sem o pedido no prazo também venceu: o app já não aceita essa volta.
 */
export function afterSignInPath(
  asked: string | null | undefined,
  pending: string | null,
  fromApp: boolean,
  fallback: string,
): string {
  const wanted = asked || pending;
  if (fromApp && !pending && (!wanted || pendingDesktopPath(wanted))) return DESKTOP_EXPIRED_PATH;
  return asked ? safeNextPath(asked) : (pending ?? fallback);
}
