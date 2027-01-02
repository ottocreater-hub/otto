"use client";

import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import { DownloadIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { downloadUrl, type DownloadId } from "@/lib/desktop/version";

/**
 * Link comum para o arquivo no GitHub. Precisa ser `_blank`: assim o aplicativo abre o navegador; na mesma
 * janela, quem tivesse texto não salvo veria "Sair sem salvar?" só por baixar.
 */
export function DownloadLink({
  file,
  again = false,
  onDownload,
  ...props
}: {
  file: DownloadId;
  /** Já baixou uma vez: o botão vira "Baixar de novo". */
  again?: boolean;
  onDownload: (link: HTMLElement) => void;
} & Omit<ComponentProps<typeof Button>, "asChild" | "onClick">) {
  const t = useTranslations("studio.appUpdate");
  return (
    <Button asChild {...props}>
      <a
        href={downloadUrl(file)}
        target="_blank"
        rel="noopener"
        onClick={(event) => onDownload(event.currentTarget)}
      >
        {again ? null : <DownloadIcon aria-hidden="true" data-icon="inline-start" />}
        {t(again ? "again" : "download")}
        <span className="sr-only">{`, ${t("inBrowser")}`}</span>
      </a>
    </Button>
  );
}
