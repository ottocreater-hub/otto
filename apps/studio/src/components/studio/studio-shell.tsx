"use client";

import type { ReactNode } from "react";
import { AppHeader } from "@/components/app/app-header";
import { AppSidebar } from "@/components/app/app-sidebar";
import { BottomNav } from "@/components/app/main-nav";
import { CardSheet } from "@/components/studio/card-sheet";
import { CardsProvider } from "@/components/studio/cards-provider";
import { ImagesProvider } from "@/components/studio/images-provider";
import { NewCardFab } from "@/components/studio/new-card-button";
import { SearchProvider } from "@/components/studio/search";

/**
 * Estrutura do app e dados comuns: lista de cartões (com checagem periódica), barra lateral, cabeçalho do celular,
 * painel do cartão aberto e barra do celular. Os dados ficam acima da barra lateral para ela mostrar o número de atrasados.
 */
export function StudioShell({ email, children }: { email: string; children: ReactNode }) {
  return (
    <CardsProvider>
      <ImagesProvider>
        <SearchProvider>
          <div className="flex min-h-svh flex-1">
            <AppSidebar email={email} />
            <div className="flex min-w-0 flex-1 flex-col">
              <AppHeader email={email} />
              {children}
            </div>
          </div>
          <CardSheet />
          <NewCardFab />
          <BottomNav />
        </SearchProvider>
      </ImagesProvider>
    </CardsProvider>
  );
}
