"use client";

import { ListFilter, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { useCards } from "@/components/studio/cards-provider";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { parsePlatforms, PLATFORMS, type Platform } from "@/lib/cards/model";
import { PLATFORM_STYLE } from "@/lib/ui/studio-labels";
import { cn } from "@/lib/utils";

/** Filtro de rede guardado na URL (`?platform=tiktok,youtube`). Vale para quadro e calendário. */
export function usePlatformFilter() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const selected = parsePlatforms(params.get("platform"));
  const set = useCallback(
    (next: Platform[]) => {
      const q = new URLSearchParams(params.toString());
      if (next.length === 0) q.delete("platform");
      else q.set("platform", next.join(","));
      const s = q.toString();
      router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );
  return { selected, set };
}

/** Filtro de rede em menu: o botão mostra até 2 redes escolhidas e "+N" no resto. */
export function PlatformFilter() {
  const t = useTranslations("studio");
  const c = useTranslations("studio.contents");
  const { selected, set } = usePlatformFilter();
  const names = selected.map((p) => t(`platform.${p}`));
  const label =
    names.length === 0
      ? c("filterNetwork")
      : names.length <= 2
        ? names.join(", ")
        : `${names.slice(0, 2).join(", ")} +${names.length - 2}`;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-label={t("filter.label")}
          className={cn("text-muted-foreground", selected.length > 0 && "bg-muted text-foreground")}
        >
          <ListFilter aria-hidden="true" data-icon="inline-start" />
          {label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {PLATFORMS.map((p) => (
          <DropdownMenuCheckboxItem
            key={p}
            checked={selected.includes(p)}
            onSelect={(e) => e.preventDefault()}
            onCheckedChange={(on) => {
              const next = on ? [...selected, p] : selected.filter((x) => x !== p);
              set(PLATFORMS.filter((x) => next.includes(x)));
            }}
          >
            <span
              aria-hidden="true"
              className={cn("size-1.5 rounded-full", PLATFORM_STYLE[p].dot)}
            />
            {t(`platform.${p}`)}
          </DropdownMenuCheckboxItem>
        ))}
        {selected.length > 0 ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => set([])}>{c("clear")}</DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** "Ao vivo" quando a checagem funciona; senão pede para atualizar. */
export function LiveIndicator() {
  const t = useTranslations("studio.live");
  const { live, refresh } = useCards();
  if (live) {
    return (
      <span
        className="inline-flex items-center gap-2 text-sm whitespace-nowrap text-muted-foreground"
        role="status"
      >
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-stage-published-dot opacity-60 motion-reduce:animate-none" />
          <span className="relative inline-flex size-2 rounded-full bg-stage-published-dot" />
        </span>
        {t("on")}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-2 text-sm text-muted-foreground" role="status">
      {t("off")}
      <Button variant="outline" size="sm" onClick={() => void refresh()}>
        <RefreshCw aria-hidden="true" data-icon="inline-start" />
        {t("refresh")}
      </Button>
    </span>
  );
}
