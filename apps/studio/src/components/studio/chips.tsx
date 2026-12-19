"use client";

import { useTranslations } from "next-intl";
import type { CardStatus, Platform } from "@/lib/cards/model";
import { PLATFORM_STYLE, STAGE_STYLE } from "@/lib/ui/studio-labels";
import { cn } from "@/lib/utils";

/** Rede em texto com uma bolinha de cor. Informação, não botão: sem borda e sem pílula. Sem logos de marca. */
export function PlatformChip({ platform, className }: { platform: Platform; className?: string }) {
  const t = useTranslations("studio.platform");
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn("size-1.5 rounded-full", PLATFORM_STYLE[platform].dot)}
      />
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
