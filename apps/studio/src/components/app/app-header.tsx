"use client";

import { useTranslations } from "next-intl";
import { AccountMenu } from "@/components/app/user-menu";
import { SearchIcon } from "@/components/icons";
import { useOpenSearch } from "@/components/studio/search";
import { Button } from "@/components/ui/button";

/** Topo só do celular (no desktop a navegação fica na barra lateral; aqui ela é a barra de baixo). */
export function AppHeader({ email }: { email: string }) {
  const t = useTranslations("studio.nav");
  const openSearch = useOpenSearch();
  return (
    <header className="app-header sticky top-0 z-40 bg-background md:hidden desktop:sm:hidden">
      <div className="flex h-14 w-full items-center justify-between gap-2 px-3 desktop:pr-[max(12px,var(--win-right))] desktop:pl-[max(12px,var(--win-left))]">
        <AccountMenu email={email} className="hover:bg-muted" />
        <Button variant="ghost" size="icon" aria-label={t("search")} onClick={openSearch}>
          <SearchIcon aria-hidden="true" className="size-5" />
        </Button>
      </div>
    </header>
  );
}
