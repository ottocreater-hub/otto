"use client";

import { Menu } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { NAV_LINKS } from "@/components/marketing/nav-links";
import { accountHref, landingHref } from "@/i18n/links";
import { LanguageToggle } from "@/components/app/language-menu";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

/** Menu da nav no mobile. O Sheet vai para o body, por isso leva a classe `dark` própria. */
export function MobileMenu({ signedIn }: { signedIn: boolean }) {
  const t = useTranslations("marketing.nav");
  const locale = useLocale();
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t("openMenu")} className="rounded-full">
          <Menu aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent side="top" className="dark rounded-b-3xl">
        <SheetHeader className="sr-only">
          <SheetTitle>{t("menuTitle")}</SheetTitle>
          <SheetDescription>{t("menuDescription")}</SheetDescription>
        </SheetHeader>
        <nav aria-label={t("mainLabel")} className="flex flex-col px-4 pt-10">
          {NAV_LINKS.map((link) => (
            <SheetClose asChild key={link.hash}>
              <Link
                href={landingHref(locale, link.hash)}
                className="flex h-12 items-center rounded-lg text-lg font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {t(link.labelKey)}
              </Link>
            </SheetClose>
          ))}
        </nav>
        <Separator />
        <div className="px-4 pb-6">
          <LanguageToggle className="mb-4" />
          <SheetClose asChild>
            {signedIn ? (
              <Button asChild size="cta" className="w-full">
                <Link prefetch={false} href={accountHref(locale, "/dashboard")}>
                  {t("openDashboard")}
                </Link>
              </Button>
            ) : (
              <Button asChild variant="outline" size="cta" className="w-full">
                <Link prefetch={false} href={accountHref(locale, "/signup")}>
                  {t("signUp")}
                </Link>
              </Button>
            )}
          </SheetClose>
        </div>
      </SheetContent>
    </Sheet>
  );
}
