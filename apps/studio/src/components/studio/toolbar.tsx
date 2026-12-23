"use client";

import { FilterIcon, RefreshIcon } from "@/components/icons";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { useCards } from "@/components/studio/cards-provider";
import { PlatformIcon } from "@/components/studio/platform-icon";
import { Button } from "@/components/ui/button";
import { useDesktop } from "@/hooks/use-desktop";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { parsePlatforms, PLATFORMS, type Platform } from "@/lib/cards/model";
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
  const desktop = useDesktop();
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
          variant="secondary"
          aria-label={t("filter.label")}
          title={desktop ? t("filter.label") : undefined}
          className={cn(
            "desktop:sm:max-lg:w-8 desktop:sm:max-lg:px-0!",
            selected.length > 0 && "bg-accent text-accent-foreground",
          )}
        >
          <FilterIcon aria-hidden="true" data-icon="inline-start" />
          <span className="desktop:sm:max-lg:sr-only">{label}</span>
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
            <PlatformIcon platform={p} />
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

/** Só aparece quando a checagem falha, e então pede para atualizar. */
export function LiveIndicator() {
  const t = useTranslations("studio.live");
  const { live, refresh } = useCards();
  return (
    <span
      className={
        live ? "sr-only" : "inline-flex items-center gap-2 text-[13px] text-muted-foreground"
      }
      role="status"
    >
      {live ? null : (
        <>
          {t("off")}
          <Button variant="outline" size="sm" onClick={() => void refresh()}>
            <RefreshIcon aria-hidden="true" data-icon="inline-start" />
            {t("refresh")}
          </Button>
        </>
      )}
    </span>
  );
}
