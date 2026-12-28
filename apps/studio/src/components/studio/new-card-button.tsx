"use client";

import { PlusIcon } from "@/components/icons";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useCardUrl } from "@/components/studio/card-url";

/** Telas do celular em que se cria cartão; nas outras o botão só atrapalharia. */
const ROUTES = ["/today", "/board", "/calendar"];

/** "+" flutuante do celular, acima da barra de baixo. No desktop, "Novo cartão" fica na barra lateral (no aplicativo, no cabeçalho). */
export function NewCardFab() {
  const t = useTranslations("app.header");
  const pathname = usePathname();
  const { open } = useCardUrl();
  if (!ROUTES.includes(pathname)) return null;
  return (
    <Button
      size="icon"
      className="fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 size-14 rounded-full shadow-float max-sm:size-14 md:hidden desktop:sm:hidden"
      aria-label={t("newProject")}
      data-fab={pathname}
      onClick={() => open("new")}
    >
      <PlusIcon aria-hidden="true" className="size-6" />
    </Button>
  );
}
