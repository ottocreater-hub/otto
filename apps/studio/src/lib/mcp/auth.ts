import { isApiToken } from "@dino/shared";

/**
 * Extrai o token do cabeçalho `Authorization: Bearer <token>`. Só esse cabeçalho autentica: cookie de sessão é
 * ignorado. Devolve `null` quando falta ou o formato não é `dino_` + 64 hex (aí a rota responde 401 sem tocar no banco).
 */
export function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer ([^\s]+)$/i.exec(header);
  const token = match?.[1];
  return token && isApiToken(token) ? token : null;
}
