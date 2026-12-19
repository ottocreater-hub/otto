"use client";

import { Check, Copy } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/** "Scan ID: …" com botão de copiar, para suporte (spec 06 §6). */
export function CopyIdButton({ id }: { id: string }) {
  const t = useTranslations("scan.copyId");
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(id);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t("error"));
    }
  }
  return (
    <Button type="button" variant="ghost" size="icon-xs" onClick={copy} aria-label={t("label")}>
      {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
    </Button>
  );
}
