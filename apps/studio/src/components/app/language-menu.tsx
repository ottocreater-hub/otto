"use client";

import { CheckIcon, ChevronDownIcon, LanguagesIcon } from "@/components/icons";
import { useLocale, useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { useTransition } from "react";
import { captureFormDraft } from "@/components/app/form-draft-restore";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { setLocale } from "@/i18n/actions";
import {
  isLocale,
  localeFromSegment,
  LOCALES,
  LOCALE_NAMES,
  segmentOf,
  type Locale,
} from "@/i18n/locales";
import { cn } from "@/lib/utils";
import { sessionWatch } from "@/lib/auth/session-gone";

/**
 * Troca de idioma sem sair da página.
 * - Páginas com prefixo (landing, lista de espera e privacidade): vai para a mesma página em `/{outro}`, na mesma
 *   âncora. O caminho sai só do conjunto conhecido, nunca de valor do cliente (sem open redirect).
 * - Páginas de cookie (login, app): grava o cookie por Server Action e atualiza a página.
 * Nos dois casos o cookie é gravado, então a escolha vale nas próximas visitas.
 */
function usePickLocale() {
  const pathname = usePathname();
  const current = useLocale();
  const [isPending, startTransition] = useTransition();

  function pick(next: string) {
    // Trocar de idioma recarrega: não por cima de texto sem salvar com a sessão encerrada.
    if (!isLocale(next) || next === current || sessionWatch.hold()) return;
    // Rota com prefixo: `/{segmento}` mais uma das páginas públicas, e nada além disso.
    const [, segment = "", ...rest] = pathname.split("/");
    const prefixed =
      localeFromSegment(segment) === null
        ? null
        : (["", "/waitlist", "/privacy"].find(
            (page) => page === rest.map((p) => `/${p}`).join(""),
          ) ?? null);
    startTransition(async () => {
      captureFormDraft();
      await setLocale(next);
      if (prefixed === null) {
        // Recarga completa: `router.refresh()` remontaria o formulário vazio e deixaria uma cópia
        // oculta com ids repetidos (o `[locale]` muda). Os campos voltam por `FormDraftRestore`.
        window.location.reload();
        return;
      }
      // Também navegação completa: um `router.push` entre `/pt` e `/en` deixaria a página antiga oculta no DOM.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- navegação completa de propósito
      window.location.href = `/${segmentOf(next)}${prefixed}${window.location.hash}`;
    });
  }

  return { current: current as Locale, pick, isPending };
}

/** Menu com as três opções. `nav` mostra ícone e código (EN); `footer`, o nome inteiro. */
export function LanguageMenu({
  variant,
  className,
}: {
  variant: "nav" | "footer";
  className?: string;
}) {
  const t = useTranslations("lang");
  const { current, pick, isPending } = usePickLocale();
  const names = LOCALE_NAMES[current];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-label={t("label")}
          disabled={isPending}
          className={cn(
            variant === "nav" && "gap-1.5 rounded-full text-muted-foreground",
            variant === "footer" && "text-muted-foreground",
            className,
          )}
        >
          {variant === "nav" ? (
            <>
              <LanguagesIcon aria-hidden="true" className="size-4" />
              {names.short}
            </>
          ) : (
            <>
              {names.name}
              <ChevronDownIcon aria-hidden="true" data-icon="inline-end" />
            </>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <LanguageItems current={current} onPick={pick} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Itens do menu (reusados no menu do usuário). A opção atual leva o ✓. */
export function LanguageItems({
  current,
  onPick,
}: {
  current: Locale;
  onPick: (locale: string) => void;
}) {
  return LOCALES.map((locale) => (
    <DropdownMenuItem
      key={locale}
      lang={locale}
      aria-current={locale === current ? "true" : undefined}
      onSelect={() => onPick(locale)}
    >
      {LOCALE_NAMES[locale].name}
      {locale === current ? <CheckIcon aria-hidden="true" className="ml-auto" /> : null}
    </DropdownMenuItem>
  ));
}

/** Seletor do menu mobile: linha "Language" com EN | ES | PT, largura total. */
export function LanguageToggle({ className }: { className?: string }) {
  const t = useTranslations("lang");
  const { current, pick, isPending } = usePickLocale();
  return (
    <div className={cn("flex items-center justify-between gap-4", className)}>
      <span className="text-sm text-muted-foreground">{t("label")}</span>
      <ToggleGroup
        type="single"
        variant="outline"
        value={current}
        disabled={isPending}
        aria-label={t("label")}
        onValueChange={(value) => {
          if (value) pick(value);
        }}
        className="w-48"
      >
        {LOCALES.map((locale) => (
          <ToggleGroupItem
            key={locale}
            value={locale}
            lang={locale}
            aria-label={LOCALE_NAMES[locale].name}
            aria-current={locale === current ? "true" : undefined}
            className="h-11 flex-1 data-[state=on]:bg-foreground data-[state=on]:font-semibold data-[state=on]:text-background data-[state=on]:hover:bg-foreground data-[state=on]:hover:text-background"
          >
            {LOCALE_NAMES[locale].short}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

export { usePickLocale };
