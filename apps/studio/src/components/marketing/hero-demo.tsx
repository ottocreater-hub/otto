"use client";

import { Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { PlatformChip, StageBadge } from "@/components/studio/chips";
import type { CardStatus, Platform } from "@/lib/cards/model";
import { cn } from "@/lib/utils";

const DEMO: {
  key: "demo1" | "demo2" | "demo3" | "demo4" | "demo5" | "demo6" | "demo7";
  platform: Platform;
  status: CardStatus;
}[] = [
  { key: "demo1", platform: "tiktok", status: "idea" },
  { key: "demo2", platform: "tiktok", status: "recording" },
  { key: "demo3", platform: "youtube", status: "script" },
  { key: "demo4", platform: "instagram", status: "recording" },
  { key: "demo5", platform: "x", status: "script" },
  { key: "demo6", platform: "tiktok", status: "idea" },
  { key: "demo7", platform: "linkedin", status: "idea" },
];
const COLUMNS: CardStatus[] = ["idea", "script", "recording"];

/**
 * Demo animada: pedido no chat, depois os 7 cartões entram no mini quadro, um a um.
 * Roda uma vez, quando o painel entra na tela. Com movimento reduzido tudo aparece pronto.
 * É HTML (não imagem) para o texto ser traduzido.
 */
export function HeroDemo() {
  const t = useTranslations("studio");
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(0);
  const [replied, setReplied] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- leitura única ao montar (ou carga inicial assíncrona)
      setReplied(true);
      setShown(DEMO.length);
      return;
    }
    const timers: number[] = [];
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        timers.push(window.setTimeout(() => setReplied(true), 700));
        DEMO.forEach((_, i) => {
          timers.push(window.setTimeout(() => setShown(i + 1), 1100 + 400 + i * 120));
        });
      },
      { threshold: 0.3 },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  return (
    <div
      ref={ref}
      className="relative mx-auto grid w-full max-w-[1100px] gap-4 rounded-3xl border bg-card/60 p-4 text-left md:p-6 lg:grid-cols-[2fr_3fr]"
    >
      <span className="absolute top-3 right-4 rounded-full border bg-background px-2 py-0.5 font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
        {t("landing.demoLabel")}
      </span>

      <div
        className="flex flex-col justify-center gap-3 rounded-2xl border bg-background/60 p-4"
        aria-label="chat"
      >
        <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-secondary px-3 py-2 text-sm">
          <span className="sr-only">
            {t("landing.demoYou")}
            {":"}{" "}
          </span>
          {t("landing.demoUser")}
        </div>
        <div
          className={cn(
            "flex max-w-[90%] items-start gap-2 rounded-2xl rounded-bl-sm border px-3 py-2 text-sm transition-all duration-300 motion-reduce:transition-none",
            replied ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0",
          )}
        >
          <Sparkles aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
          <span>
            <span className="sr-only">
              {t("landing.demoAi")}
              {":"}{" "}
            </span>
            {t("landing.demoClaude")}
          </span>
        </div>
      </div>

      <div
        className="grid min-h-[260px] grid-cols-3 gap-2 rounded-2xl border bg-background/60 p-2"
        aria-hidden="true"
      >
        {COLUMNS.map((status) => (
          <div key={status} className="flex min-w-0 flex-col gap-2 rounded-xl bg-muted/30 p-1.5">
            <StageBadge status={status} className="self-start" />
            {DEMO.map((c, i) =>
              c.status === status && i < shown ? (
                <div
                  key={c.key}
                  className="animate-in rounded-lg border bg-card p-2 duration-300 fade-in slide-in-from-top-2 motion-reduce:animate-none"
                >
                  <PlatformChip platform={c.platform} className="h-5 px-1.5 text-[10px]" />
                  <p className="mt-1.5 line-clamp-2 text-xs leading-4 font-medium">
                    {t(`landing.${c.key}`)}
                  </p>
                </div>
              ) : null,
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
