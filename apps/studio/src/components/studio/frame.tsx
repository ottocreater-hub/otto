import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/*
 * Moldura do aplicativo de computador (a partir de 640 px): cabeçalho de 48 px parado e só o conteúdo rola.
 * Todas as classes são `desktop:`, então no navegador os blocos daqui não mudam nada.
 */

/** No `<main>` da tela. */
export const FRAME_MAIN = "desktop:sm:flex desktop:sm:min-h-0 desktop:sm:flex-col desktop:sm:p-0";

/** No bloco de largura máxima logo dentro do `<main>`. */
export const FRAME_COLUMN =
  "desktop:sm:flex desktop:sm:min-h-0 desktop:sm:max-w-none desktop:sm:flex-1 desktop:sm:flex-col desktop:sm:p-0";

/** No cabeçalho da tela. A folga da direita deixa livre a área dos botões da janela. */
export const FRAME_BAR =
  "desktop:sm:mb-0 desktop:sm:h-(--strip) desktop:sm:shrink-0 desktop:sm:flex-nowrap desktop:sm:items-center desktop:sm:gap-2 desktop:sm:border-b desktop:sm:pr-[calc(var(--win-right)+12px)] desktop:sm:pl-5";

export const FRAME_TITLE = "desktop:sm:text-[15px] desktop:sm:leading-5 desktop:sm:tracking-normal";

/**
 * A única parte que rola, abaixo do cabeçalho. O `relative` segura os `sr-only` (são `absolute`):
 * sem ele, esticariam a página e a janela inteira rolaria. `frame-scroll` tira o conteúdo rolado da área
 * de arrastar (`globals.css`).
 */
export const FRAME_SCROLL =
  "frame-scroll desktop:sm:relative desktop:sm:min-h-0 desktop:sm:flex-1 desktop:sm:overflow-y-auto";

export function ScreenBody({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={FRAME_SCROLL}>
      <div
        className={cn(
          "desktop:sm:mx-auto desktop:sm:w-full desktop:sm:px-5 desktop:sm:py-5",
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}

/** Enquanto a tela carrega: no app, o cabeçalho já fica no lugar (só a forma, sem dado nenhum). */
export function ScreenFallback() {
  return (
    <main className={cn("flex-1", FRAME_MAIN)} aria-busy="true">
      <div
        aria-hidden="true"
        className="hidden desktop:sm:block desktop:sm:h-(--strip) desktop:sm:border-b"
      />
    </main>
  );
}

/** Antes da checagem da sessão: a barra lateral e o cabeçalho só em formas, sem nada da pessoa. */
export function FrameSkeleton() {
  return (
    <div
      className="min-h-svh desktop:sm:flex desktop:sm:h-svh desktop:sm:min-h-0 desktop:sm:flex-none"
      aria-busy="true"
    >
      <div
        aria-hidden="true"
        className="hidden shrink-0 border-r bg-sidebar desktop:sm:block desktop:sm:w-62 desktop:sm:max-lg:w-52"
      >
        <div className="h-(--strip)" />
        <div className="space-y-0.5 px-2.5">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="h-8 rounded-[8px] bg-sidebar-accent" />
          ))}
        </div>
      </div>
      <div
        aria-hidden="true"
        className="hidden desktop:sm:block desktop:sm:h-(--strip) desktop:sm:flex-1 desktop:sm:border-b"
      />
    </div>
  );
}
