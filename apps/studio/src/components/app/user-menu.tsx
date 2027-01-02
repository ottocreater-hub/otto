"use client";

import {
  BellIcon,
  ChevronDownIcon,
  DownloadIcon,
  KeyIcon,
  LanguagesIcon,
  LogOutIcon,
  MonitorIcon,
  MoonIcon,
  PaletteIcon,
  PlugIcon,
  ShieldIcon,
  SparklesIcon,
  SunIcon,
} from "@/components/icons";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import Link from "next/link";
import { useRef, useState, type RefObject } from "react";
import { useHasPassword } from "@/components/app/account-access";
import { LanguageItems, usePickLocale } from "@/components/app/language-menu";
import { LogoutDialog, useLogout } from "@/components/auth/logout-button";
import { OttoMark } from "@/components/brand/otto-mark";
import { useNotices } from "@/components/notices/notices-provider";
import { useOpenReminders } from "@/components/studio/reminders-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Locale } from "@/i18n/locales";
import { privacyHref } from "@/i18n/links";
import { useConnected } from "@/lib/cards/use-connected";
import { cn } from "@/lib/utils";

/** Versão nova (no app), conectar (só no celular), novidades, lembretes, tema, idioma e sair. */
function UserMenuItems({
  trigger,
  logout,
}: {
  trigger: RefObject<HTMLButtonElement | null>;
  logout: ReturnType<typeof useLogout>;
}) {
  const openReminders = useOpenReminders();
  const notices = useNotices();
  const tu = useTranslations("studio.appUpdate");
  const tw = useTranslations("studio.whatsNew");
  const connected = useConnected();
  const tn = useTranslations("studio.nav");
  const tco = useTranslations("studio.connect");
  const tr = useTranslations("studio.reminders");
  const { theme = "light", setTheme } = useTheme();
  const t = useTranslations("app.userMenu");
  const hasPassword = useHasPassword();
  const locale = useLocale() as Locale;
  const { run, isPending } = logout;
  const language = usePickLocale();
  return (
    <>
      {/* Enquanto houver versão nova, mesmo com o card fechado. */}
      {notices?.update ? (
        <DropdownMenuItem
          className="max-md:min-h-11"
          onSelect={() => notices.openInstall(trigger.current)}
        >
          <DownloadIcon aria-hidden="true" />
          {tu("menu")}
        </DropdownMenuItem>
      ) : null}
      {/* No computador o caminho fica no rodapé da barra lateral. */}
      <DropdownMenuItem asChild className="min-h-11 md:hidden desktop:sm:hidden">
        <Link href="/connect">
          <PlugIcon aria-hidden="true" />
          {tn("connect")}
          {connected ? (
            <>
              <span aria-hidden="true" className="ml-auto size-2 rounded-full bg-success" />
              <span className="sr-only">{tco("connected")}</span>
            </>
          ) : null}
        </Link>
      </DropdownMenuItem>
      {notices ? (
        <DropdownMenuItem
          className="max-md:min-h-11"
          onSelect={() => notices.openNewsMenu(trigger.current)}
        >
          <SparklesIcon aria-hidden="true" />
          {tw("menu")}
        </DropdownMenuItem>
      ) : null}
      {openReminders ? (
        <DropdownMenuItem onSelect={() => openReminders(trigger.current)}>
          <BellIcon aria-hidden="true" />
          {tr("menu")}
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          <PaletteIcon aria-hidden="true" />
          {t("theme")}
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
            <DropdownMenuRadioItem value="system">
              <MonitorIcon aria-hidden="true" />
              {t("system")}
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="light">
              <SunIcon aria-hidden="true" />
              {t("light")}
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="dark">
              <MoonIcon aria-hidden="true" />
              {t("dark")}
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          <LanguagesIcon aria-hidden="true" />
          {t("language")}
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <LanguageItems current={language.current} onPick={language.pick} />
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      {hasPassword ? null : (
        <DropdownMenuItem asChild className="max-md:min-h-11">
          <Link prefetch={false} href="/create-password">
            <KeyIcon aria-hidden="true" />
            {t("createPassword")}
          </Link>
        </DropdownMenuItem>
      )}
      {/* `<a>` comum: a página tem o idioma no endereço. */}
      <DropdownMenuItem asChild className="max-md:min-h-11">
        <a href={privacyHref(locale)}>
          <ShieldIcon aria-hidden="true" />
          {t("privacy")}
        </a>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        disabled={isPending}
        onSelect={(event) => {
          event.preventDefault();
          run();
        }}
      >
        <LogOutIcon aria-hidden="true" />
        {isPending ? t("loggingOut") : t("logOut")}
      </DropdownMenuItem>
    </>
  );
}

/** Menu da conta (mascote, nome, seta), na barra lateral e no topo do celular. Idioma e tema só aqui. */
export function AccountMenu({ email, className }: { email: string; className?: string }) {
  const t = useTranslations("app.userMenu");
  const [open, setOpen] = useState(false);
  // A pergunta de sair vive fora do menu, que fecha para ela aparecer.
  const logout = useLogout({ onAsk: () => setOpen(false) });

  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <>
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <button
            ref={trigger}
            type="button"
            className={cn(
              "flex h-10 items-center gap-2.5 rounded-sm px-2.5 text-left text-sm font-semibold transition-colors duration-150 hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-solid max-md:h-11",
              className,
            )}
          >
            <OttoMark className="size-6" />
            <span className="flex-1">Otto</span>
            <span className="sr-only">{t("account")}</span>
            <ChevronDownIcon aria-hidden="true" className="size-4 text-muted-foreground" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-60">
          <DropdownMenuLabel className="truncate font-normal">{email}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <UserMenuItems trigger={trigger} logout={logout} />
        </DropdownMenuContent>
      </DropdownMenu>
      <LogoutDialog {...logout} />
    </>
  );
}
