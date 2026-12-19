"use server";

import { cookies } from "next/headers";
import { isLocale, LOCALE_COOKIE } from "@/i18n/locales";
import { localeCookieOptions } from "@/i18n/cookie";

/**
 * Grava a escolha manual de idioma (ela vence país e navegador). Só aceita valores da lista:
 * qualquer outra coisa é ignorada. Não recebe nem devolve caminho, então não abre redirect.
 */
export async function setLocale(value: string): Promise<void> {
  if (!isLocale(value)) return;
  (await cookies()).set(LOCALE_COOKIE, value, localeCookieOptions());
}
