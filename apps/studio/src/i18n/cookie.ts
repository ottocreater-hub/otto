import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, type Locale } from "@/i18n/locales";

/** Atributos do cookie de idioma: não é segredo, mas só o servidor precisa lê-lo. */
export function localeCookieOptions() {
  return {
    path: "/",
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    maxAge: LOCALE_COOKIE_MAX_AGE,
  };
}

export function localeCookie(locale: Locale) {
  return { name: LOCALE_COOKIE, value: locale, ...localeCookieOptions() };
}
