import { DesktopFlag } from "@/components/app/desktop-flag";
import { NotFoundFallback } from "@/components/not-found-fallback";
import { ThemeProvider } from "@/components/theme-provider";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import en from "../../messages/en.json";
import "./globals.css";

/**
 * Reserva para o que não tem idioma no endereço (arquivo ou `/api` inexistente): não passa pelo layout do site, então
 * sai no idioma padrão. Endereços de tela caem na `[locale]/not-found`, no idioma do visitante.
 */
export default function NotFound() {
  return (
    <>
      <DesktopFlag />
      <div aria-hidden="true" className="drag-strip hidden desktop:block" />
      <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
        <NotFoundFallback
          locale={DEFAULT_LOCALE}
          messages={{ pageNotFound: en.pageNotFound, common: en.common }}
        />
      </ThemeProvider>
    </>
  );
}
