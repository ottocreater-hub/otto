"use client";

import { CalendarDays, Plus, SquareKanban } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { DinoMark } from "@/components/brand/dino-mark";
import { useCardUrl } from "@/components/studio/card-url";
import { LiveIndicator, PlatformFilter } from "@/components/studio/toolbar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const VIEWS = [
  { href: "/board", key: "board", icon: SquareKanban },
  { href: "/calendar", key: "calendar", icon: CalendarDays },
] as const;

/** Topo comum de /board e /calendar: a base "Conteúdos" com as visões como abas (trocam de rota e levam o filtro de rede). */
export function ContentsHeader() {
  const t = useTranslations("studio.contents");
  const nav = useTranslations("studio.nav");
  const pathname = usePathname();
  const search = useSearchParams();
  const { open } = useCardUrl();
  const platform = search.get("platform");
  const suffix = platform ? `?platform=${encodeURIComponent(platform)}` : "";

  return (
    <header className="mx-auto w-full max-w-[1400px] px-6 pt-10 md:px-8 md:pt-14">
      <DinoMark className="mb-3 size-10" />
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-sans text-[28px] leading-9 font-bold tracking-[-0.01em]">
            {t("title")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("description")}</p>
        </div>
        <div className="pt-2 text-xs">
          <LiveIndicator />
        </div>
      </div>
      <div className="mt-6 flex items-center gap-1 border-b">
        <div role="tablist" aria-label={t("views")} className="flex items-center gap-1">
          {VIEWS.map(({ href, key, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={`${href}${suffix}`}
                role="tab"
                aria-selected={active}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative inline-flex h-9 items-center gap-1.5 px-2 text-sm text-muted-foreground transition-colors duration-100 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
                  active &&
                    "font-medium text-foreground after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:bg-foreground",
                )}
              >
                <Icon aria-hidden="true" className="size-4" />
                {nav(key)}
              </Link>
            );
          })}
        </div>
        <div className="ml-auto flex items-center gap-1 pb-1">
          <PlatformFilter />
          <Button size="sm" className="max-sm:w-8 max-sm:px-0" onClick={() => open("new")}>
            <Plus aria-hidden="true" data-icon="inline-start" className="max-sm:m-0" />
            <span className="max-sm:sr-only">{t("new")}</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
