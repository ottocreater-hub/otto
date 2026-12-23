"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { DinoMascot } from "@/components/brand/dino-mascot";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

/**
 * A nossa página de endereço inexistente. No navegador o botão vai ao início do site; no aplicativo, a "Hoje"
 * (sem sessão, o proxy leva à entrada): a página de divulgação não existe no app.
 */
export function NotFoundView() {
  const t = useTranslations("pageNotFound");
  return (
    <main className="flex min-h-svh flex-col items-center justify-center px-5 py-10 desktop:pt-(--strip)">
      <Empty className="flex-none">
        <EmptyHeader>
          <EmptyMedia>
            <DinoMascot pose="couldnt-test" className="size-36 md:size-44" sizes="176px" priority />
          </EmptyMedia>
          <EmptyTitle>
            <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">{t("title")}</h1>
          </EmptyTitle>
          <EmptyDescription className="max-w-[44ch] text-muted-foreground">
            {t("description")}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild size="xl" className="desktop:hidden">
            <Link href="/" prefetch={false}>
              {t("home")}
            </Link>
          </Button>
          <Button asChild size="xl" className="hidden desktop:inline-flex">
            <Link href="/today" prefetch={false}>
              {t("home")}
            </Link>
          </Button>
        </EmptyContent>
      </Empty>
    </main>
  );
}
