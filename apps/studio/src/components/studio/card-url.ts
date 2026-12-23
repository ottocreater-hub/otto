"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";

/** Rotas que mostram o cartão em Sheet. Em qualquer outra, abrir um cartão leva ao quadro. */
const SHEET_ROUTES = ["/today", "/board", "/calendar"];

/**
 * O cartão aberto vive na URL (`?card=<id>` ou `?card=new`), junto com `status`, `date` e `title` do cartão novo.
 * Abrir e fechar preservam o resto da URL (filtro de rede, visão do calendário).
 */
export function useCardUrl() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const open = useCallback(
    (card: string, extra?: { status?: string; date?: string; title?: string }) => {
      const onSheetRoute = SHEET_ROUTES.includes(pathname);
      const next = new URLSearchParams(onSheetRoute ? params.toString() : "");
      next.set("card", card);
      next.delete("status");
      next.delete("date");
      next.delete("title");
      if (card === "new") {
        if (extra?.status) next.set("status", extra.status);
        if (extra?.date) next.set("date", extra.date);
        if (extra?.title) next.set("title", extra.title);
      }
      router.push(`${onSheetRoute ? pathname : "/board"}?${next.toString()}`, { scroll: false });
    },
    [params, pathname, router],
  );

  const close = useCallback(() => {
    const next = new URLSearchParams(params.toString());
    next.delete("card");
    next.delete("status");
    next.delete("date");
    next.delete("title");
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [params, pathname, router]);

  return { open, close, current: params.get("card") };
}
