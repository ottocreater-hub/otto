"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { FRAME_BAR, FRAME_TITLE } from "@/components/studio/frame";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Topo de Séries, Modelos e Números: título e, à direita, o que a tela precisar. */
export function PlainHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className={cn("mb-6 flex flex-wrap items-center gap-x-2 gap-y-3", FRAME_BAR)}>
      <h1
        className={cn(
          "mr-auto min-w-0 text-[30px] leading-9 font-semibold tracking-[-0.022em] md:text-[34px] md:leading-10",
          FRAME_TITLE,
          "desktop:sm:truncate",
        )}
      >
        {title}
      </h1>
      {children}
    </header>
  );
}

/** Três formas do tamanho dos cartões da tela. */
export function ListSkeleton({ className }: { className?: string }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className={cn("h-28 w-full rounded-xl", className)} />
      ))}
    </div>
  );
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const t = useTranslations("studio.board");
  return (
    <Empty role="alert">
      <EmptyHeader>
        <EmptyDescription>{message}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="secondary" className="max-md:h-11" onClick={onRetry}>
          {t("retry")}
        </Button>
      </EmptyContent>
    </Empty>
  );
}
