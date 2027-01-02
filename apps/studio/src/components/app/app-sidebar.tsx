"use client";

import { PlusIcon, SearchIcon } from "@/components/icons";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { NAV_ITEMS } from "@/components/app/main-nav";
import { useNotices } from "@/components/notices/notices-provider";
import { UpdateCard } from "@/components/notices/update-card";
import { AccountMenu } from "@/components/app/user-menu";
import { useCardUrl } from "@/components/studio/card-url";
import { useIsMac, useOpenSearch } from "@/components/studio/search";
import { useOverdueCount } from "@/components/studio/use-overdue";
import { useDesktop } from "@/hooks/use-desktop";
import { useConnected } from "@/lib/cards/use-connected";
import { cn } from "@/lib/utils";

const ITEM =
  "desktop:sm:h-8 desktop:sm:rounded-[8px] flex h-8.5 w-full shrink-0 items-center gap-2.5 rounded-sm px-2.5 text-sm transition-colors duration-150 hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-solid";

/** Avisa a barra lateral enquanto o link em que está ainda carrega a tela. */
function PendingNav({
  href,
  onChange,
}: {
  href: string;
  onChange: (update: (current: string | null) => string | null) => void;
}) {
  const { pending } = useLinkStatus();
  useEffect(() => {
    if (!pending) return;
    onChange(() => href);
    return () => onChange((current) => (current === href ? null : current));
  }, [pending, href, onChange]);
  return null;
}

/** Barra lateral do desktop: conta, ações, telas e, no rodapé, a conexão com o Claude. */
export function AppSidebar({ email }: { email: string }) {
  const t = useTranslations("studio.nav");
  const header = useTranslations("app.header");
  const connectT = useTranslations("studio.connect");
  const todayT = useTranslations("studio.today");
  const overdue = useOverdueCount();
  const pathname = usePathname();
  // No aplicativo o item clicado já fica marcado enquanto a tela nova não chega.
  const desktop = useDesktop();
  const [going, setGoing] = useState<string | null>(null);
  const current = desktop && going ? going : pathname;
  const search = useSearchParams();
  const connected = useConnected();
  const { open } = useCardUrl();
  const openSearch = useOpenSearch();
  const mac = useIsMac();
  const platform = search.get("platform");
  const suffix = platform ? `?platform=${encodeURIComponent(platform)}` : "";
  const updateCard = useNotices()?.card === "update";

  function navLink({ href, labelKey, icon, activeIcon }: (typeof NAV_ITEMS)[number]) {
    const active = current === href;
    const Icon = active ? activeIcon : icon;
    // O filtro de rede acompanha a troca entre Quadro e Calendário.
    const carries = href === "/board" || href === "/calendar";
    return (
      <Link
        key={href}
        href={carries ? `${href}${suffix}` : href}
        aria-current={active ? "page" : undefined}
        data-nav={href}
        className={cn(
          ITEM,
          active && "bg-accent font-semibold text-accent-foreground hover:bg-accent",
          href === "/connect" && "mt-auto",
        )}
      >
        <PendingNav href={href} onChange={setGoing} />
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
  }

  return (
    <aside className="sticky top-0 hidden h-svh w-62 shrink-0 flex-col gap-4 overflow-y-auto bg-sidebar px-2.5 py-3 text-sidebar-foreground md:flex desktop:sm:flex desktop:sm:gap-0.5 desktop:sm:border-r desktop:sm:pt-0 desktop:sm:max-lg:w-52">
      <div className="space-y-0.5">
        {/* No aplicativo o menu da conta fica na faixa da janela, depois dos botões dela. */}
        <div className="desktop:sm:flex desktop:sm:h-(--strip) desktop:sm:shrink-0 desktop:sm:items-center desktop:sm:pl-[max(0px,calc(var(--win-left)-18px))]">
          <AccountMenu email={email} className="w-full desktop:sm:h-8 desktop:sm:w-auto" />
        </div>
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
        <button type="button" className={cn(ITEM, "desktop:hidden")} onClick={() => open("new")}>
          <PlusIcon aria-hidden="true" className="size-4.5 text-muted-foreground" />
          {header("newProject")}
        </button>
      </div>

      {/* Com o card de versão nova, só os destinos rolam: Conectar e o card ficam à vista. */}
      <nav
        aria-label={t("sidebarLabel")}
        className={cn("flex flex-1 flex-col gap-0.5", updateCard && "min-h-0")}
      >
        <div
          className={
            updateCard
              ? "flex min-h-0 flex-col gap-0.5 overflow-y-auto [&>a]:focus-visible:-outline-offset-2"
              : "contents"
          }
        >
          {NAV_ITEMS.filter((item) => item.href !== "/connect").map(navLink)}
        </div>
        {NAV_ITEMS.filter((item) => item.href === "/connect").map(navLink)}
      </nav>
      <UpdateCard place="sidebar" />
    </aside>
  );
}
