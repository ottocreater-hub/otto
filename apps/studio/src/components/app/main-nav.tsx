"use client";

import {
  BoardDuotoneIcon,
  BoardIcon,
  CalendarDuotoneIcon,
  CalendarIcon,
  ChartDuotoneIcon,
  ChartIcon,
  type Icon,
  LayersDuotoneIcon,
  LayersIcon,
  PlugDuotoneIcon,
  PlugIcon,
  SunDuotoneIcon,
  SunIcon,
} from "@/components/icons";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useOverdueCount } from "@/components/studio/use-overdue";
import { cn } from "@/lib/utils";

export const NAV_ITEMS: readonly {
  href: "/today" | "/board" | "/calendar" | "/series" | "/numbers" | "/connect";
  labelKey: "today" | "board" | "calendar" | "series" | "numbers" | "connect";
  shortKey: "today" | "board" | "agenda" | "series" | "numbers" | "connectShort";
  icon: Icon;
  /** Bold Duotone, só no item ativo. */
  activeIcon: Icon;
}[] = [
  {
    href: "/today",
    labelKey: "today",
    shortKey: "today",
    icon: SunIcon,
    activeIcon: SunDuotoneIcon,
  },
  {
    href: "/board",
    labelKey: "board",
    shortKey: "board",
    icon: BoardIcon,
    activeIcon: BoardDuotoneIcon,
  },
  {
    href: "/calendar",
    labelKey: "calendar",
    shortKey: "agenda",
    icon: CalendarIcon,
    activeIcon: CalendarDuotoneIcon,
  },
  {
    href: "/series",
    labelKey: "series",
    shortKey: "series",
    icon: LayersIcon,
    activeIcon: LayersDuotoneIcon,
  },
  {
    href: "/numbers",
    labelKey: "numbers",
    shortKey: "numbers",
    icon: ChartIcon,
    activeIcon: ChartDuotoneIcon,
  },
  {
    href: "/connect",
    labelKey: "connect",
    shortKey: "connectShort",
    icon: PlugIcon,
    activeIcon: PlugDuotoneIcon,
  },
];

/**
 * Barra inferior do celular: 5 destinos, respeitando a área segura do aparelho. "Conectar ao Claude" não é um deles:
 * no celular fica no menu da conta.
 */
export function BottomNav() {
  const t = useTranslations("studio.nav");
  const today = useTranslations("studio.today");
  const label = useTranslations("app.nav");
  const pathname = usePathname();
  const overdue = useOverdueCount();
  // O filtro de rede acompanha a troca entre Quadro e Calendário.
  const platform = useSearchParams().get("platform");
  const suffix = platform ? `?platform=${encodeURIComponent(platform)}` : "";
  return (
    <nav
      aria-label={label("label")}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden desktop:sm:hidden"
    >
      <ul className="mx-auto grid h-full max-w-md grid-cols-5">
        {NAV_ITEMS.filter((item) => item.href !== "/connect").map((item) => {
          const active = pathname === item.href;
          const Icon = active ? item.activeIcon : item.icon;
          return (
            <li key={item.href} className="min-w-0">
              <Link
                href={
                  item.href === "/board" || item.href === "/calendar"
                    ? `${item.href}${suffix}`
                    : item.href
                }
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-14 flex-col items-center justify-center gap-0.5 text-xs focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-solid",
                  active ? "font-medium text-primary" : "text-muted-foreground",
                )}
              >
                <span className="relative">
                  <Icon aria-hidden="true" className="size-6" />
                  {item.href === "/today" && overdue > 0 ? (
                    <>
                      <span
                        aria-hidden="true"
                        className="absolute -top-1 left-full ml-0.5 text-xs font-medium text-warning tabular-nums"
                      >
                        {overdue}
                      </span>
                      <span className="sr-only">{today("overdueCount", { count: overdue })}</span>
                    </>
                  ) : null}
                </span>
                <span className="max-w-full truncate px-0.5">{t(item.shortKey)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
