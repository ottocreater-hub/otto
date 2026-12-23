"use client";

import { NextIntlClientProvider } from "next-intl";
import type { ComponentProps } from "react";
import { NotFoundView } from "@/components/not-found-view";

// Provedor no cliente: o do servidor leria o pedido para achar o idioma, e a 404 de reserva entra na árvore de todas
// as páginas, que deixariam de ser estáticas.
export function NotFoundFallback(
  props: Pick<ComponentProps<typeof NextIntlClientProvider>, "locale" | "messages">,
) {
  return (
    <NextIntlClientProvider {...props} timeZone="UTC">
      <NotFoundView />
    </NextIntlClientProvider>
  );
}
