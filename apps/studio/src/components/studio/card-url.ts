"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import type { TemplateDraft } from "@/components/studio/series/templates";
import { sessionWatch } from "@/lib/auth/session-gone";

/** Rotas que mostram o cartão em Sheet. Em qualquer outra, abrir um cartão leva ao quadro. */
const SHEET_ROUTES = ["/today", "/board", "/calendar", "/numbers", "/series"];

/** Quem estava com o foco quando o painel abriu: é para lá que ele volta ao fechar. */
let opener: Element | null = null;

/** Gancho e roteiro do modelo para o "Novo cartão": grandes demais para irem no endereço. */
let draftForNew: TemplateDraft | null = null;
export const newCardDraft = () => draftForNew;

/**
 * Para onde o foco volta quando o painel fecha. O painel abre pela URL, sem um botão "dono", e sem isto o foco cairia
 * no começo da página. Se quem abriu sumiu (a busca, ou o cartão que mudou de coluna), vale o próprio cartão.
 */
export function focusBackTarget(cardId: string | null): HTMLElement | null {
  const usable = (el: Element | null): el is HTMLElement =>
    el instanceof HTMLElement &&
    el !== document.body &&
    el.isConnected &&
    el.getClientRects().length > 0;
  if (usable(opener)) return opener;
  if (!cardId) return null;
  const same = document.querySelectorAll(`[data-card-opener="${CSS.escape(cardId)}"]`);
  return [...same].find(usable) ?? null;
}

/**
 * Muda só o endereço, sem pedir a tela ao servidor (o Next acompanha pelo History API). Com `router.replace`, fechar a
 * ficha sem internet recarregava a página, e o texto ainda não salvo ia junto.
 */
export function showUrl(href: string, { replace = false }: { replace?: boolean } = {}) {
  window.history[replace ? "replaceState" : "pushState"](null, "", href);
}

/**
 * O cartão aberto vive na URL (`?card=<id>` ou `?card=new`), junto com `status`, `date` e `title` do cartão novo.
 * Abrir e fechar preservam o resto da URL (filtro de rede, visão do calendário).
 */
export function useCardUrl() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const open = useCallback(
    (
      card: string,
      extra?: { status?: string; date?: string; title?: string; draft?: TemplateDraft },
      /**
       * `replace`: troca a entrada atual do histórico, para "voltar" não passar por ela.
       * `here`: abre por cima desta tela, sem pedir nada ao servidor (serve sem internet).
       */
      { replace = false, here = false }: { replace?: boolean; here?: boolean } = {},
    ) => {
      // Trocar de cartão com o painel já aberto não muda para onde o foco volta.
      if (!params.get("card")) opener = document.activeElement;
      // Sessão encerrada com texto pendente: abrir um cartão não pode pedir outra tela ao servidor.
      const onSheetRoute = here || SHEET_ROUTES.includes(pathname) || sessionWatch.hold();
      const next = new URLSearchParams(onSheetRoute ? params.toString() : "");
      next.set("card", card);
      next.delete("status");
      next.delete("date");
      next.delete("title");
      if (card === "new") {
        draftForNew = extra?.draft ?? null;
        if (extra?.status) next.set("status", extra.status);
        if (extra?.date) next.set("date", extra.date);
        if (extra?.title) next.set("title", extra.title);
      }
      if (onSheetRoute) showUrl(`${pathname}?${next.toString()}`, { replace });
      else router[replace ? "replace" : "push"](`/board?${next.toString()}`, { scroll: false });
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
    showUrl(query ? `${pathname}?${query}` : pathname, { replace: true });
  }, [params, pathname]);

  return { open, close, current: params.get("card") };
}
