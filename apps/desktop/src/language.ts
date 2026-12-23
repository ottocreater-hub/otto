/**
 * O idioma do app é o do site, guardado no cookie `dino_locale`. Na primeira abertura, o app grava
 * o do computador, para a primeira tela e o menu não saírem em idiomas diferentes. É o único cookie
 * que o app lê, sempre pelo nome: os de sessão nunca são listados nem lidos.
 */
import type { Locale } from "./i18n";

export const LOCALE_COOKIE = "dino_locale";
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export interface CookieJar {
  get(filter: { url: string; name: string }): Promise<{ value: string }[]>;
  set(details: {
    url: string;
    name: string;
    value: string;
    path: string;
    httpOnly: boolean;
    secure: boolean;
    sameSite: "lax";
    expirationDate: number;
  }): Promise<void>;
}

const asLocale = (value: string | undefined): Locale | null =>
  value === "pt-BR" || value === "es" || value === "en" ? value : null;

async function read(cookies: CookieJar, appOrigin: string) {
  const [cookie] = await cookies.get({ url: appOrigin, name: LOCALE_COOKIE });
  return cookie?.value;
}

/** A escolha guardada; `null` se não houver, não der para ler ou não for um idioma do Otto. */
export async function savedLocale(cookies: CookieJar, appOrigin: string): Promise<Locale | null> {
  try {
    return asLocale(await read(cookies, appOrigin));
  } catch {
    return null;
  }
}

/** Antes de abrir o site: usa a escolha guardada ou grava o idioma do computador. */
export async function startLocale(
  cookies: CookieJar,
  appOrigin: string,
  system: Locale,
  now: () => number = Date.now,
): Promise<Locale> {
  try {
    const value = await read(cookies, appOrigin);
    // Um valor desconhecido é do site: não é sobrescrito.
    if (value !== undefined) return asLocale(value) ?? system;
    // Mesmos atributos do site (`apps/studio/src/i18n/cookie.ts`).
    await cookies.set({
      url: appOrigin,
      name: LOCALE_COOKIE,
      value: system,
      path: "/",
      httpOnly: true,
      secure: appOrigin.startsWith("https:"),
      sameSite: "lax",
      expirationDate: Math.floor(now() / 1000) + ONE_YEAR_SECONDS,
    });
  } catch {
    // Sem o cookie, o app abre no idioma do computador.
  }
  return system;
}
