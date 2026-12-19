/**
 * Parsing estrito do destino recebido pelo proxy. Não usa `URL` de propósito: o `URL` normaliza
 * `0x7f.1` para `127.0.0.1` e esconderia a tentativa. Aqui o texto é lido como veio.
 */
export interface ParsedTarget {
  /** Nome em minúsculas ou IPv6 sem colchetes. */
  host: string;
  port: number;
}

const MAX_AUTHORITY_LENGTH = 300;
const HOST_CHARS = "[A-Za-z0-9._-]+";
const CONNECT_RE = new RegExp(`^(?:\\[([0-9a-fA-F:.]{2,45})\\]|(${HOST_CHARS})):(\\d{1,5})$`);
const AUTHORITY_RE = new RegExp(
  `^(?:\\[([0-9a-fA-F:.]{2,45})\\]|(${HOST_CHARS}))(?::(\\d{1,5}))?$`,
);

function toPort(text: string | undefined, fallback: number | undefined): number | null {
  if (text === undefined) return fallback ?? null;
  const port = Number(text);
  return port >= 1 && port <= 65535 ? port : null;
}

/** Alvo de `CONNECT host:port`. `null` ⇒ 400. */
export function parseConnectTarget(authority: string): ParsedTarget | null {
  if (authority.length === 0 || authority.length > MAX_AUTHORITY_LENGTH) return null;
  const match = CONNECT_RE.exec(authority);
  if (!match) return null;
  const port = toPort(match[3], undefined);
  const host = match[1] ?? match[2];
  if (port === null || host === undefined) return null;
  return { host: host.toLowerCase(), port };
}

export type AbsoluteTarget =
  | { kind: "ok"; host: string; port: number; path: string }
  | { kind: "userinfo"; host: string; port: number }
  | { kind: "bad" };

/** Alvo de `GET http://host[:port]/path HTTP/1.1`. Forma de origem (`/x`) e outros esquemas ⇒ `bad`. */
export function parseAbsoluteTarget(requestTarget: string): AbsoluteTarget {
  if (requestTarget.length === 0 || requestTarget.length > 16384) return { kind: "bad" };
  // eslint-disable-next-line no-control-regex
  if (/[\u0000- \u007f-\u009f\\]/.test(requestTarget)) return { kind: "bad" };
  const scheme = /^http:\/\/([^/?#]*)([^#]*)/i.exec(requestTarget);
  if (!scheme) return { kind: "bad" };
  const rawAuthority = scheme[1] ?? "";
  const rest = scheme[2] ?? "";
  const at = rawAuthority.lastIndexOf("@");
  const authority = at >= 0 ? rawAuthority.slice(at + 1) : rawAuthority;
  const match = AUTHORITY_RE.exec(authority);
  if (!match) return { kind: "bad" };
  const port = toPort(match[3], 80);
  const host = match[1] ?? match[2];
  if (port === null || host === undefined) return { kind: "bad" };
  if (at >= 0) return { kind: "userinfo", host: host.toLowerCase(), port };
  const path = rest === "" ? "/" : rest.startsWith("?") ? `/${rest}` : rest;
  return { kind: "ok", host: host.toLowerCase(), port, path };
}

/** Valor do cabeçalho `Host` reescrito a partir do alvo (nunca do que o cliente mandou). */
export function hostHeaderFor(host: string, port: number): string {
  const base = host.includes(":") ? `[${host}]` : host;
  return port === 80 ? base : `${base}:${port}`;
}
