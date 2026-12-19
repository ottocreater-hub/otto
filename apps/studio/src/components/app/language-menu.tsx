"use client";

import { Check, ChevronDown, Languages } from "lucide-react";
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

/**
 * Troca de idioma sem sair da página.
 * - Páginas com prefixo (landing e lista de espera): vai para `/{outro}` ou `/{outro}/waitlist` na mesma
 *   âncora. O caminho sai só do conjunto conhecido, nunca de valor do cliente (sem open redirect).
 * - Páginas de cookie (login, app): grava o cookie por Server Action e atualiza a página.
 * Nos dois casos o cookie é gravado, então a escolha vale nas próximas visitas.
 */
function usePickLocale() {
  const pathname = usePathname();
  const current = useLocale();
  const [isPending, startTransition] = useTransition();

  function pick(next: string) {
    if (!isLocale(next) || next === current) return;
    // Rota com prefixo: `/{segmento}` ou `/{segmento}/waitlist`, e nada além disso.
    const [, segment = "", ...rest] = pathname.split("/");
    const prefixed =
      localeFromSegment(segment) !== null && (rest.length === 0 || rest.join("/") === "waitlist")
        ? rest.length === 0
          ? ""
          : "/waitlist"
        : null;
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
  dark = false,
  className,
}: {
  variant: "nav" | "footer";
  /** Telas escuras (landing): o menu vai para o body e precisa da classe `dark` própria. */
  dark?: boolean;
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
              <Languages aria-hidden="true" className="size-4" />
              {names.short}
            </>
          ) : (
            <>
              {names.name}
              <ChevronDown aria-hidden="true" data-icon="inline-end" />
            </>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={cn(dark && "dark")}>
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
      {locale === current ? <Check aria-hidden="true" className="ml-auto" /> : null}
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
            className="flex-1 data-[state=on]:bg-foreground data-[state=on]:font-semibold data-[state=on]:text-background data-[state=on]:hover:bg-foreground data-[state=on]:hover:text-background"
          >
            {LOCALE_NAMES[locale].short}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

export { usePickLocale };
