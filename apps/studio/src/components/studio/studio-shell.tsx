"use client";

import { Suspense, type ReactNode } from "react";
import { AppHeader } from "@/components/app/app-header";
import { AppSidebar } from "@/components/app/app-sidebar";
import { BottomNav } from "@/components/app/main-nav";
import { PasswordUpdatedToast } from "@/components/app/password-updated-toast";
import { CardSheet } from "@/components/studio/card-sheet";
import { CardsProvider } from "@/components/studio/cards-provider";
import { DesktopCommands } from "@/components/studio/desktop-commands";
import { ImagesProvider } from "@/components/studio/images-provider";
import { NewCardFab } from "@/components/studio/new-card-button";
import { RemindersDialogProvider } from "@/components/studio/reminders-dialog";
import { RemindersHost } from "@/components/studio/reminders-host";
import { SearchProvider } from "@/components/studio/search";
import { SessionGoneNotice } from "@/components/studio/session-gone-notice";
import { UnsavedNotice } from "@/components/studio/unsaved-notice";

/**
 * Estrutura do app e dados comuns: lista de cartões (com checagem periódica), barra lateral, cabeçalho do celular,
 * painel do cartão aberto e barra do celular. Os dados ficam acima da barra lateral para ela mostrar o número de atrasados.
 */
export function StudioShell({ email, children }: { email: string; children: ReactNode }) {
  return (
    <CardsProvider>
      <ImagesProvider>
        <SearchProvider>
          <RemindersDialogProvider>
            <div className="flex min-h-svh flex-1 desktop:sm:h-svh desktop:sm:min-h-0 desktop:sm:flex-none desktop:sm:overflow-hidden">
              <AppSidebar email={email} />
              <div className="flex min-w-0 flex-1 flex-col desktop:sm:relative desktop:sm:min-h-0 desktop:sm:overflow-y-auto">
                <AppHeader email={email} />
                {children}
              </div>
            </div>
            <CardSheet />
            <Suspense fallback={null}>
              <DesktopCommands />
            </Suspense>
            <NewCardFab />
            <BottomNav />
            {/* Cartão fechado com texto sem salvar: avisa e leva de volta a ele. */}
            <Suspense fallback={null}>
              <UnsavedNotice />
            </Suspense>
            {/* Sessão encerrada no banco: sai para o login, ou segura na tela o texto que não salvou. */}
            <SessionGoneNotice />
            {/* Confirma a troca de senha e limpa o "?updated=1" do endereço. */}
            <Suspense fallback={null}>
              <PasswordUpdatedToast />
            </Suspense>
            {/* Sem isto não há lembrete: é o relógio, o cartaz e o aviso do computador. */}
            <RemindersHost />
          </RemindersDialogProvider>
        </SearchProvider>
      </ImagesProvider>
    </CardsProvider>
  );
}
