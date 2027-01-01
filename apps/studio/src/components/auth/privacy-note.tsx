import { getLocale, getTranslations } from "next-intl/server";
import { authLinkClass } from "@/components/auth/auth-heading";
import type { Locale } from "@/i18n/locales";
import { privacyHref } from "@/i18n/links";
import { cn } from "@/lib/utils";

/**
 * "Veja a política de privacidade." no fim de Entrar e de Criar conta: cinza e sublinhado, não roxo.
 * `<a>` comum: a página tem o idioma no endereço (ver i18n/links).
 */
export async function PrivacyNote({ className }: { className?: string }) {
  const t = await getTranslations("auth");
  const href = privacyHref((await getLocale()) as Locale);
  return (
    <p className={cn("mt-4 text-center text-[13px] text-muted-foreground", className)}>
      {t.rich("privacy", {
        link: (chunks) => (
          <a
            href={href}
            className={cn(authLinkClass, "font-normal text-muted-foreground underline")}
          >
            {chunks}
          </a>
        ),
      })}
    </p>
  );
}
