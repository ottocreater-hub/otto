"use client";

import { ChevronsUpDown, Menu, Moon, Plus, Plug, SquareKanban, Sun, Monitor } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { LanguageMenu } from "@/components/app/language-menu";
import { UserMenuItems } from "@/components/app/user-menu";
import { DinoMark } from "@/components/brand/dino-mark";
import { DinoMascot } from "@/components/brand/dino-mascot";
import { useCardUrl } from "@/components/studio/card-url";
import { useOverdueCount } from "@/components/studio/use-overdue";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useConnected } from "@/lib/cards/use-connected";
import { cn } from "@/lib/utils";

const ITEM =
  "flex h-8 w-full items-center gap-2 rounded-sm px-3 text-sm text-sidebar-foreground/80 transition-colors duration-100 outline-none hover:bg-sidebar-accent focus-visible:ring-3 focus-visible:ring-ring/50";
const ITEM_ACTIVE = "bg-sidebar-accent font-medium text-sidebar-accent-foreground";

function ThemeMenu() {
  const t = useTranslations("app.userMenu");
  const { theme = "light", setTheme } = useTheme();
  const Icon = theme === "dark" ? Moon : theme === "system" ? Monitor : Sun;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className={ITEM}>
          <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
          {t("theme")}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="w-44">
        <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
          <DropdownMenuRadioItem value="system">
            <Monitor aria-hidden="true" />
            {t("system")}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="light">
            <Sun aria-hidden="true" />
            {t("light")}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">
            <Moon aria-hidden="true" />
            {t("dark")}
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Conteúdo da barra (desktop e menu do celular). `onNavigate` fecha o menu do celular ao navegar. */
export function SidebarContent({ email, onNavigate }: { email: string; onNavigate?: () => void }) {
  const t = useTranslations("studio.nav");
  const account = useTranslations("app.userMenu");
  const header = useTranslations("app.header");
  const connectT = useTranslations("studio.connect");
  const todayT = useTranslations("studio.today");
  const overdue = useOverdueCount();
  const pathname = usePathname();
  const search = useSearchParams();
  const connected = useConnected();
  const { open } = useCardUrl();
  const suffix = search.get("platform") ? `?platform=${search.get("platform")}` : "";
  const inContents = pathname === "/board" || pathname === "/calendar";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={account("account")}
            className="mx-2 mt-3 flex h-12 items-center gap-2 rounded-sm px-3 text-left transition-colors duration-100 outline-none hover:bg-sidebar-accent focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <DinoMark className="size-6 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm leading-4 font-semibold">Otto</span>
              <span className="block truncate text-xs text-muted-foreground">{email}</span>
            </span>
            <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-60">
          <DropdownMenuLabel className="truncate font-normal text-muted-foreground">
            {email}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <UserMenuItems />
        </DropdownMenuContent>
      </DropdownMenu>

      <div className="mt-2 space-y-0.5 px-2">
        <button
          type="button"
          className={ITEM}
          onClick={() => {
            onNavigate?.();
            open("new");
          }}
        >
          <Plus aria-hidden="true" className="size-4 text-muted-foreground" />
          {header("newProject")}
        </button>
      </div>

      <nav aria-label={t("sidebarLabel")} className="mt-2 flex-1 space-y-0.5 overflow-y-auto px-2">
        <Link
          href="/today"
          onClick={onNavigate}
          aria-current={pathname === "/today" ? "page" : undefined}
          className={cn(ITEM, pathname === "/today" && ITEM_ACTIVE)}
        >
          <Sun aria-hidden="true" className="size-4 text-muted-foreground" />
          <span className="flex-1 truncate">{t("today")}</span>
          {overdue > 0 ? (
            <>
              <span
                aria-hidden="true"
                className="min-w-5 rounded-full bg-amber-100 px-1.5 text-center text-xs font-medium text-amber-800 tabular-nums dark:bg-amber-500/20 dark:text-amber-300"
              >
                {overdue}
              </span>
              <span className="sr-only">{todayT("overdueCount", { count: overdue })}</span>
            </>
          ) : null}
        </Link>
        <p className="px-3 pt-4 pb-1 text-xs font-medium text-muted-foreground">{t("space")}</p>
        <div
          className={cn(ITEM, "cursor-default hover:bg-transparent", inContents && "font-medium")}
        >
          <SquareKanban aria-hidden="true" className="size-4 text-muted-foreground" />
          {t("contents")}
        </div>
        {(
          [
            ["/board", "board"],
            ["/calendar", "calendar"],
          ] as const
        ).map(([href, key]) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={`${href}${suffix}`}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(ITEM, "pl-8", active && ITEM_ACTIVE)}
            >
              {t(key)}
            </Link>
          );
        })}
        <Link
          href="/connect"
          onClick={onNavigate}
          aria-current={pathname === "/connect" ? "page" : undefined}
          className={cn(ITEM, pathname === "/connect" && ITEM_ACTIVE)}
        >
          <Plug aria-hidden="true" className="size-4 text-muted-foreground" />
          <span className="flex-1 truncate">{t("connect")}</span>
          {connected ? (
            <>
              <span aria-hidden="true" className="size-1.5 rounded-full bg-stage-published-dot" />
              <span className="sr-only">{connectT("connected")}</span>
            </>
          ) : null}
        </Link>
      </nav>

      <div className="mt-auto space-y-0.5 px-2 pb-3">
        <LanguageMenu variant="footer" className="w-full justify-start px-3" />
        <ThemeMenu />
        <DinoMascot
          pose="empty"
          sizes="56px"
          className="mx-3 mt-2 size-14 opacity-90 [@media(max-height:640px)]:hidden"
        />
      </div>
    </div>
  );
}

/** Barra fixa do desktop. */
export function AppSidebar({ email }: { email: string }) {
  return (
    <aside className="sticky top-0 hidden h-svh w-60 shrink-0 border-r bg-sidebar text-sidebar-foreground md:flex md:flex-col">
      <SidebarContent email={email} />
    </aside>
  );
}

/** Botão do cabeçalho do celular: abre a mesma barra numa gaveta à esquerda. */
export function MobileMenu({ email }: { email: string }): ReactNode {
  const t = useTranslations("studio.nav");
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t("menu")}>
          <Menu aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" showCloseButton={false} className="w-72 gap-0 bg-sidebar p-0">
        <SheetTitle className="sr-only">{t("menu")}</SheetTitle>
        <SheetDescription className="sr-only">{t("sidebarLabel")}</SheetDescription>
        <SidebarContent email={email} onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}
