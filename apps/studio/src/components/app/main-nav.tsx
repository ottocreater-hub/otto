"use client";

import { CalendarDays, Plug, SquareKanban, Sun, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useOverdueCount } from "@/components/studio/use-overdue";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const NAV_ITEMS: readonly {
  href: "/today" | "/board" | "/calendar" | "/connect";
  labelKey: "today" | "board" | "calendar" | "connect";
  shortKey: "today" | "board" | "agenda" | "connectShort";
  icon: LucideIcon;
}[] = [
  { href: "/today", labelKey: "today", shortKey: "today", icon: Sun },
  { href: "/board", labelKey: "board", shortKey: "board", icon: SquareKanban },
  { href: "/calendar", labelKey: "calendar", shortKey: "agenda", icon: CalendarDays },
  { href: "/connect", labelKey: "connect", shortKey: "connectShort", icon: Plug },
];

export function MainNav() {
  const t = useTranslations("studio.nav");
  const label = useTranslations("app.nav");
  const pathname = usePathname();
  return (
    <nav aria-label={label("label")} className="hidden gap-1 md:flex">
      {NAV_ITEMS.map((item) => {
        const active = pathname === item.href;
        const Icon = item.icon;
        return (
          <Button
            key={item.href}
            asChild
            variant="ghost"
            size="sm"
            className={cn(active ? "bg-muted text-foreground" : "text-muted-foreground")}
          >
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              title={t(item.labelKey)}
            >
              <Icon aria-hidden="true" data-icon="inline-start" />
              <span className={cn(item.href === "/connect" && "max-lg:sr-only")}>
                {t(item.labelKey)}
              </span>
            </Link>
          </Button>
        );
      })}
    </nav>
  );
}

/** Barra inferior do celular: 4 destinos, respeitando a área segura do aparelho. */
export function BottomNav() {
  const t = useTranslations("studio.nav");
  const today = useTranslations("studio.today");
  const label = useTranslations("app.nav");
  const pathname = usePathname();
  const overdue = useOverdueCount();
  return (
    <nav
      aria-label={label("label")}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="mx-auto grid h-full max-w-md grid-cols-4">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <li key={item.href} className="min-w-0">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  active ? "font-semibold text-foreground" : "text-muted-foreground",
                )}
              >
                <span className="relative">
                  <Icon aria-hidden="true" className="size-5" />
                  {item.href === "/today" && overdue > 0 ? (
                    <>
                      <span
                        aria-hidden="true"
                        className="absolute -top-1.5 -right-2.5 min-w-4 rounded-full bg-amber-500 px-1 text-center text-[10px] leading-4 font-semibold text-white tabular-nums"
                      >
                        {overdue}
                      </span>
                      <span className="sr-only">{today("overdueCount", { count: overdue })}</span>
                    </>
                  ) : null}
                </span>
                <span className="max-w-full truncate px-1">{t(item.shortKey)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
