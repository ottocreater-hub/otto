"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { toast } from "sonner";
import { VideoIcon } from "@/components/icons";
import type { Take } from "@/components/studio/recorder/recorder";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Module = typeof import("@/components/studio/recorder/recorder");

let loading: Promise<Module> | null = null;

/** O modo gravação vem à parte (traz o leitor de Markdown) e é pedido assim que o botão aparece. */
function loadRecorder(): Promise<Module> {
  loading ??= import("@/components/studio/recorder/recorder").catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}

/** Põe o cursor no roteiro, esperando o painel do cartão aparecer se for preciso. */
export function focusScript(tries = 40) {
  const script = document.getElementById("card-script");
  if (script) script.focus();
  else if (tries > 0) window.setTimeout(() => focusScript(tries - 1), 50);
}

type Session = {
  Recorder: Module["Recorder"];
  take: Take;
  onWrite: () => void;
};

/**
 * Abre o modo gravação a partir de uma tela: `start` no clique e `recorder` em algum lugar dela.
 * `preload`: há um botão à mostra.
 */
export function useRecorder(preload = true) {
  const t = useTranslations("studio");
  const [session, setSession] = useState<Session | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const writing = useRef<(() => void) | null>(null);

  useEffect(() => {
    // Falhou agora (sem rede): o clique tenta de novo.
    if (preload) loadRecorder().catch(() => {});
  }, [preload]);

  async function start(take: Take, from: HTMLElement, onWrite: () => void) {
    opener.current = from;
    writing.current = null;
    try {
      const { Recorder } = await loadRecorder();
      setSession({ Recorder, take, onWrite });
    } catch {
      toast.error(t("recorder.loadError"), {
        action: { label: t("board.retry"), onClick: () => void start(take, from, onWrite) },
      });
    }
  }

  const recorder = session ? (
    <session.Recorder
      take={session.take}
      onClose={() => setSession(null)}
      onWrite={() => {
        writing.current = session.onWrite;
        setSession(null);
      }}
      onCloseFocus={(event) => {
        event.preventDefault();
        if (writing.current) writing.current();
        else if (opener.current?.isConnected) opener.current.focus();
        else document.getElementById("today-now")?.focus();
      }}
    />
  ) : null;

  return { start, recorder };
}

/** "Modo gravação", nunca só "Gravar": o Otto não grava vídeo. */
export function RecordButton({
  highlight = false,
  compact = false,
  onClick,
}: {
  /** O cartão está na etapa Gravação. */
  highlight?: boolean;
  /** Na lista de Hoje: mesmo formato de "Remarcar", só o ícone no celular. */
  compact?: boolean;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  const t = useTranslations("studio.recorder");
  return (
    <Button
      type="button"
      size="sm"
      variant={compact ? "outline" : highlight ? "default" : "ghost"}
      title={t("openHint")}
      onClick={onClick}
      className={cn(
        "shrink-0",
        compact
          ? "max-sm:w-11 max-sm:bg-transparent max-sm:px-0 max-sm:text-muted-foreground"
          : "h-8 max-md:h-11",
        !compact && !highlight && "bg-accent text-accent-foreground hover:bg-accent/70",
      )}
    >
      <VideoIcon aria-hidden="true" className={cn("size-4", compact && "max-sm:size-5")} />
      <span className={cn(compact && "max-sm:sr-only")}>{t("open")}</span>
    </Button>
  );
}
