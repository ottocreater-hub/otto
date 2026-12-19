"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useMediaQuery } from "@/hooks/use-media-query";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { AUTHORIZATION_ITEMS, type AuthorizationEnglish } from "@/lib/ui/authorization-v1";

const triggerClass = "h-auto p-0 align-baseline text-sm";
const linkClass = "font-medium text-foreground underline underline-offset-3";

/** Conteúdo no idioma da página, ou o inglês (texto que vale) quando a pessoa pede "Ver em inglês". */
function useContent(english: AuthorizationEnglish | null) {
  const t = useTranslations("authorization.more");
  const [showEnglish, setShowEnglish] = useState(false);

  if (showEnglish && english) {
    return {
      title: english.title,
      items: english.items,
      footer: english.footer,
      note: t.rich("englishShown", {
        link: (chunks) => (
          <button type="button" className={linkClass} onClick={() => setShowEnglish(false)}>
            {chunks}
          </button>
        ),
      }),
    };
  }
  return {
    title: t("title"),
    items: AUTHORIZATION_ITEMS.map((id) => ({
      id,
      lead: t(`items.${id}.lead`),
      body: t(`items.${id}.body`),
    })),
    footer: t("footer"),
    note: english
      ? t.rich("courtesy", {
          link: (chunks) => (
            <button type="button" className={linkClass} onClick={() => setShowEnglish(true)}>
              {chunks}
            </button>
          ),
        })
      : null,
  };
}

type Content = ReturnType<typeof useContent>;

function Body({ content }: { content: Content }) {
  return (
    <>
      <ul className="space-y-3 text-sm leading-relaxed">
        {content.items.map((item) => (
          <li key={item.id}>
            <strong className="font-semibold">{item.lead}</strong> {item.body}
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-muted-foreground">{content.footer}</p>
      {content.note ? <p className="mt-2 text-xs text-muted-foreground">{content.note}</p> : null}
    </>
  );
}

/**
 * "Learn more" fica FORA do rótulo do checkbox (um link dentro do rótulo marcaria a caixa).
 * Em es e pt-BR, `english` traz o texto original e a nota de tradução de cortesia troca o conteúdo no lugar.
 */
export function AuthorizationLearnMore({ english }: { english: AuthorizationEnglish | null }) {
  const t = useTranslations("authorization");
  const locale = useLocale();
  const desktop = useMediaQuery("(min-width: 1024px)");
  const content = useContent(locale === DEFAULT_LOCALE ? null : english);

  if (desktop) {
    return (
      <Popover>
        <PopoverTrigger asChild>
          <Button type="button" variant="link" className={triggerClass}>
            {t("trigger")}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[420px] p-5">
          <h3 className="mb-3 font-display text-base font-semibold">{content.title}</h3>
          <Body content={content} />
        </PopoverContent>
      </Popover>
    );
  }

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button type="button" variant="link" className={triggerClass}>
          {t("trigger")}
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[85svh] overflow-y-auto px-5 pb-8">
        <SheetHeader className="px-0">
          <SheetTitle className="font-display">{content.title}</SheetTitle>
          <SheetDescription className="sr-only">{t("more.description")}</SheetDescription>
        </SheetHeader>
        <Body content={content} />
      </SheetContent>
    </Sheet>
  );
}
