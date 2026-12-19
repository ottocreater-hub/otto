"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ITEMS = [{ href: "/dashboard", labelKey: "dashboard" }] as const;

export function MainNav() {
  const t = useTranslations("app.nav");
  const pathname = usePathname();
  return (
    <nav aria-label={t("label")} className="hidden gap-1 md:flex">
      {ITEMS.map((item) => {
        const active = pathname === item.href;
        return (
          <Button
            key={item.href}
            asChild
            variant="ghost"
            size="sm"
            className={cn(active ? "bg-muted text-foreground" : "text-muted-foreground")}
          >
            <Link href={item.href} aria-current={active ? "page" : undefined}>
              {t(item.labelKey)}
            </Link>
          </Button>
        );
      })}
    </nav>
  );
}
