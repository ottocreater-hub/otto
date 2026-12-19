"use client";

import { ImageOff, Maximize2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { apiRequest } from "@/lib/client/api";

type State =
  { kind: "loading" } | { kind: "ready"; url: string } | { kind: "missing" } | { kind: "error" };

/**
 * Screenshot do check (spec 06 §3). A URL assinada (300 s) só entra num `<img>`; nunca é guardada nem mostrada
 * como texto. Se a imagem falhar (URL expirada), pede outra UMA vez automaticamente.
 */
export function EvidenceScreenshot({
  artifactId,
  finalUrl,
}: {
  artifactId: string | null;
  finalUrl: string | null;
}) {
  const t = useTranslations("scan.screenshot");
  const [state, setState] = useState<State>(artifactId ? { kind: "loading" } : { kind: "missing" });
  const [zoom, setZoom] = useState(false);
  const autoRetried = useRef(false);

  const load = useCallback(async () => {
    if (!artifactId) return;
    setState({ kind: "loading" });
    const res = await apiRequest<{ url: string }>(`/api/artifacts/${artifactId}/url`);
    if (res.ok) setState({ kind: "ready", url: res.data.url });
    else setState(res.code === "not_found" ? { kind: "missing" } : { kind: "error" });
  }, [artifactId]);

  useEffect(() => {
    // Busca a URL assinada ao montar (carregamento inicial de dados externos).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  function onImageError() {
    if (!autoRetried.current) {
      autoRetried.current = true;
      void load();
    } else {
      setState({ kind: "error" });
    }
  }

  const alt = finalUrl ? t("altWithUrl", { url: finalUrl }) : t("alt");

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex h-10 items-center justify-between border-b px-4">
        <h3 className="text-sm font-medium">{t("title")}</h3>
        <Badge variant="outline">{t("desktop")}</Badge>
      </div>
      {state.kind === "loading" ? (
        <Skeleton className="aspect-[16/10] w-full rounded-none" />
      ) : state.kind === "ready" ? (
        <>
          <button
            type="button"
            onClick={() => setZoom(true)}
            className="group relative block w-full cursor-zoom-in focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
            aria-label={t("open")}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- URL assinada de 5 min, não serve para next/image */}
            <img
              src={state.url}
              alt={alt}
              onError={onImageError}
              className="aspect-[16/10] w-full bg-muted object-cover object-top"
            />
            <span className="absolute right-2 bottom-2 rounded-md bg-background/85 p-1.5 opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
              <Maximize2 aria-hidden="true" className="size-4" />
            </span>
          </button>
          <Dialog open={zoom} onOpenChange={setZoom}>
            <DialogContent className="max-h-[92vh] w-[95vw] max-w-[min(1200px,95vw)] overflow-auto sm:max-w-[min(1200px,95vw)]">
              <DialogTitle className="sr-only">{t("title")}</DialogTitle>
              <DialogDescription className="sr-only">{alt}</DialogDescription>
              {/* eslint-disable-next-line @next/next/no-img-element -- idem */}
              <img src={state.url} alt={alt} className="w-full bg-muted object-contain" />
            </DialogContent>
          </Dialog>
        </>
      ) : (
        <div
          className="flex aspect-[16/10] w-full flex-col items-center justify-center gap-2 bg-muted px-6 text-center"
          role={state.kind === "error" ? "alert" : undefined}
        >
          <ImageOff aria-hidden="true" className="size-8 text-muted-foreground" />
          {state.kind === "error" ? (
            <>
              <p className="text-sm">{t("loadError")}</p>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  autoRetried.current = false;
                  void load();
                }}
              >
                {t("retry")}
              </Button>
            </>
          ) : (
            <>
              <p className="text-sm">{t("none")}</p>
              <p className="text-xs text-muted-foreground">{t("retention")}</p>
            </>
          )}
        </div>
      )}
      <p className="px-4 py-2 text-xs text-muted-foreground">{t("masked")}</p>
    </Card>
  );
}
