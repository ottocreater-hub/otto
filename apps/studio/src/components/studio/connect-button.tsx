"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { PlugIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * "Conectar ao Claude" das telas vazias, para quem não conectou. Enquanto não se sabe (`null`) guarda o lugar sem
 * aparecer, e nada pula quando a resposta chega.
 */
export function ConnectButton({
  connected,
  className,
}: {
  connected: boolean | null;
  className?: string;
}) {
  const t = useTranslations("studio.nav");
  if (connected) return null;
  return (
    <Button
      asChild
      variant="secondary"
      size="lg"
      className={cn("max-md:h-11", connected === null && "invisible", className)}
    >
      <Link href="/connect">
        <PlugIcon aria-hidden="true" data-icon="inline-start" className="size-4.5" />
        {t("connect")}
      </Link>
    </Button>
  );
}
