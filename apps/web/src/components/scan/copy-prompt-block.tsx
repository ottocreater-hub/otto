"use client";

import { Check, Copy, WandSparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

/** Prompt de correção copiável. Texto puro (nada de HTML). `readOnlyDemo` só mostra o botão. */
export function CopyPromptBlock({ prompt, title }: { prompt: string; title?: string }) {
  const t = useTranslations("scan.prompt");
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      toast.success(t("copiedToast"));
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t("error"));
    }
  }

  return (
    <Card className="gap-0 overflow-hidden rounded-xl bg-muted/60 py-0">
      <div className="flex h-11 items-center justify-between border-b px-4">
        <h3 className="flex items-center gap-2 text-sm font-medium">
          <WandSparkles aria-hidden="true" className="size-4 text-muted-foreground" />
          {title ?? t("title")}
        </h3>
        <Button type="button" variant="outline" size="sm" onClick={copy}>
          {copied ? (
            <Check aria-hidden="true" data-icon="inline-start" />
          ) : (
            <Copy aria-hidden="true" data-icon="inline-start" />
          )}
          <span aria-live="polite">{copied ? t("copied") : t("copy")}</span>
        </Button>
      </div>
      <pre className="max-h-64 overflow-auto p-4 font-mono text-[13px] leading-5 break-words whitespace-pre-wrap">
        {prompt}
      </pre>
    </Card>
  );
}
