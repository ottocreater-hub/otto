"use client";

import { useTranslations } from "next-intl";
import type { CardStatus, Platform } from "@/lib/cards/model";
import { PlatformIcon } from "@/components/studio/platform-icon";
import { STAGE_STYLE } from "@/lib/ui/studio-labels";
import { cn } from "@/lib/utils";

/** Rede em texto com o logo dela. Informação, não botão: sem borda e sem pílula. */
export function PlatformChip({ platform, className }: { platform: Platform; className?: string }) {
  const t = useTranslations("studio.platform");
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground",
        className,
      )}
    >
      <PlatformIcon platform={platform} className="size-3" />
      {t(platform)}
    </span>
  );
}

/** Etiqueta da etapa. O ícone só aparece quando pedido (seletor de status). */
export function StageBadge({
  status,
  className,
  showIcon = false,
}: {
  status: CardStatus;
  className?: string;
  showIcon?: boolean;
}) {
  const t = useTranslations("studio.stage");
  const style = STAGE_STYLE[status];
  const Icon = style.icon;
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1 rounded-sm px-1.5 text-xs font-medium",
        style.badge,
        className,
      )}
    >
      {showIcon ? <Icon aria-hidden="true" className="size-3.5" /> : null}
      {t(status)}
    </span>
  );
}
