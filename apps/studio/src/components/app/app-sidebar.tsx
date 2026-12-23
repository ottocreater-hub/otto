"use client";

import { PlusIcon, SearchIcon } from "@/components/icons";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { NAV_ITEMS } from "@/components/app/main-nav";
import { AccountMenu } from "@/components/app/user-menu";
import { useCardUrl } from "@/components/studio/card-url";
import { useIsMac, useOpenSearch } from "@/components/studio/search";
import { useOverdueCount } from "@/components/studio/use-overdue";
import { useConnected } from "@/lib/cards/use-connected";
import { cn } from "@/lib/utils";

const ITEM =
  "flex h-8.5 w-full shrink-0 items-center gap-2.5 rounded-sm px-2.5 text-sm transition-colors duration-150 hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-solid";

/** Barra lateral do desktop: conta, ações, telas e, no rodapé, a conexão com o Claude. */
export function AppSidebar({ email }: { email: string }) {
  const t = useTranslations("studio.nav");
  const header = useTranslations("app.header");
  const connectT = useTranslations("studio.connect");
  const todayT = useTranslations("studio.today");
  const overdue = useOverdueCount();
  const pathname = usePathname();
  const search = useSearchParams();
  const connected = useConnected();
  const { open } = useCardUrl();
  const openSearch = useOpenSearch();
  const mac = useIsMac();
  const platform = search.get("platform");
  const suffix = platform ? `?platform=${encodeURIComponent(platform)}` : "";

  return (
    <aside className="sticky top-0 hidden h-svh w-62 shrink-0 flex-col gap-4 overflow-y-auto bg-sidebar px-2.5 py-3 text-sidebar-foreground md:flex">
      <div className="space-y-0.5">
        <AccountMenu email={email} className="w-full" />
        <button
          type="button"
          className={ITEM}
          aria-keyshortcuts={mac ? "Meta+K" : "Control+K"}
          onClick={openSearch}
        >
          <SearchIcon aria-hidden="true" className="size-4.5 text-muted-foreground" />
          <span className="flex-1 text-left">{t("search")}</span>
          {mac === null ? null : (
            <kbd aria-hidden="true" className="font-sans text-xs text-muted-foreground">
              {mac ? "⌘K" : "Ctrl K"}
            </kbd>
          )}
        </button>
        <button type="button" className={ITEM} onClick={() => open("new")}>
          <PlusIcon aria-hidden="true" className="size-4.5 text-muted-foreground" />
          {header("newProject")}
        </button>
      </div>

      <nav aria-label={t("sidebarLabel")} className="flex flex-1 flex-col gap-0.5">
        {NAV_ITEMS.map(({ href, labelKey, icon, activeIcon }) => {
          const active = pathname === href;
          const Icon = active ? activeIcon : icon;
          // O filtro de rede acompanha a troca entre Quadro e Calendário.
          const carries = href === "/board" || href === "/calendar";
          return (
            <Link
              key={href}
              href={carries ? `${href}${suffix}` : href}
              aria-current={active ? "page" : undefined}
              className={cn(
                ITEM,
                active && "bg-sidebar-accent font-medium",
                href === "/connect" && "mt-auto",
              )}
            >
              <Icon
                aria-hidden="true"
                className={cn("size-4.5", active ? "text-primary" : "text-muted-foreground")}
              />
              <span className="flex-1 truncate">{t(labelKey)}</span>
              {href === "/today" && overdue > 0 ? (
                <>
                  <span aria-hidden="true" className="text-xs text-warning tabular-nums">
                    {overdue}
                  </span>
                  <span className="sr-only">{todayT("overdueCount", { count: overdue })}</span>
                </>
              ) : null}
              {href === "/connect" && connected ? (
                <>
                  <span aria-hidden="true" className="size-2 rounded-full bg-success" />
                  <span className="sr-only">{connectT("connected")}</span>
                </>
              ) : null}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
