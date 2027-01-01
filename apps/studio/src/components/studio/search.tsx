"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter, useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from "react";
import { NAV_ITEMS } from "@/components/app/main-nav";
import { CloseIcon, MoonIcon, PlusIcon, SearchIcon, SunIcon } from "@/components/icons";
import { useCardUrl } from "@/components/studio/card-url";
import { useCards } from "@/components/studio/cards-provider";
import { StageBadge } from "@/components/studio/chips";
import { PlatformIcon } from "@/components/studio/platform-icon";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { todayLocal } from "@/lib/cards/calendar";
import { LIMITS } from "@/lib/cards/model";
import { formatCardDate, formatTime } from "@/lib/ui/format";
import { moveIndex, searchResults } from "@/lib/search/results";
import { listenSearchShortcut } from "@/lib/search/shortcut";
import { sessionWatch } from "@/lib/auth/session-gone";

const isMacPlatform = () => /Mac|iPhone|iPad/.test(navigator.platform);
const noSubscribe = () => () => {};

/** `null` no servidor: o atalho só aparece depois que se sabe qual é o teclado. */
export function useIsMac(): boolean | null {
  return useSyncExternalStore<boolean | null>(noSubscribe, isMacPlatform, () => null);
}

const SearchContext = createContext<(() => void) | null>(null);

/** Abre a busca (botão da barra lateral e lupa do celular). */
export function useOpenSearch(): () => void {
  const value = useContext(SearchContext);
  if (!value) throw new Error("useOpenSearch fora do SearchProvider");
  return value;
}

/** Guarda a janela de busca e o atalho ⌘K / Ctrl K, que vale também com um campo focado. */
export function SearchProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  // Cada abertura monta uma janela nova: reaberta durante a animação de fechar, a antiga ficaria com o
  // texto digitado e por baixo do cartão que acabou de abrir.
  const [session, setSession] = useState(0);
  // O diálogo não tem botão próprio de abrir: o foco volta para quem o tinha.
  const returnTo = useRef<HTMLElement | null>(null);

  const show = useCallback(() => {
    returnTo.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSession((n) => n + 1);
    setOpen(true);
  }, []);

  useEffect(
    () =>
      listenSearchShortcut(window, document, {
        mac: isMacPlatform,
        open,
        show,
        close: () => setOpen(false),
      }),
    [open, show],
  );

  return (
    <SearchContext.Provider value={show}>
      {children}
      <SearchDialog key={session} open={open} onOpenChange={setOpen} returnTo={returnTo} />
    </SearchContext.Provider>
  );
}

function SearchDialog({
  open,
  onOpenChange,
  returnTo,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  returnTo: RefObject<HTMLElement | null>;
}) {
  const t = useTranslations("studio.search");
  // Quando a escolha leva a outra tela ou abre um cartão, quem chega cuida do foco.
  const leaving = useRef(false);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className="top-[15%] flex max-h-[min(32rem,70dvh)] translate-y-0 flex-col gap-0 overflow-hidden p-0 max-sm:top-0 max-sm:left-0 max-sm:h-dvh max-sm:max-h-none max-sm:max-w-none max-sm:translate-x-0 max-sm:rounded-none sm:max-w-[600px] desktop:max-sm:top-(--strip) desktop:max-sm:h-[calc(100dvh-var(--strip))]"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (!leaving.current) returnTo.current?.focus();
          leaving.current = false;
        }}
      >
        <DialogTitle className="sr-only">{t("title")}</DialogTitle>
        <SearchBody
          onClose={() => onOpenChange(false)}
          onLeave={() => {
            leaving.current = true;
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

type Item = { id: string; run: () => void; content: ReactNode };

/** Campo e lista. Só existe com a janela aberta: cada abertura começa vazia. */
function SearchBody({ onClose, onLeave }: { onClose: () => void; onLeave: () => void }) {
  const t = useTranslations("studio.search");
  const tCard = useTranslations("studio.card");
  const locale = useLocale();
  const nav = useTranslations("studio.nav");
  const header = useTranslations("app.header");
  const platformName = useTranslations("studio.platform");
  const common = useTranslations("common");
  const router = useRouter();
  const params = useSearchParams();
  const { cards } = useCards();
  const { open } = useCardUrl();
  const { resolvedTheme, setTheme } = useTheme();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const list = useRef<HTMLDivElement>(null);

  const dark = resolvedTheme === "dark";
  const platform = params.get("platform");
  const suffix = platform ? `?platform=${encodeURIComponent(platform)}` : "";

  const results = searchResults({
    query,
    cards,
    actions: [
      { id: "new", label: header("newProject"), icon: PlusIcon },
      { id: "theme", label: t(dark ? "themeLight" : "themeDark"), icon: dark ? SunIcon : MoonIcon },
    ],
    pages: NAV_ITEMS.map((item) => ({
      id: item.href,
      label: nav(item.labelKey),
      icon: item.icon,
      // O filtro de rede acompanha a ida para o Quadro e o Calendário.
      href: item.href === "/board" || item.href === "/calendar" ? item.href + suffix : item.href,
    })),
  });

  function option(Icon: (typeof NAV_ITEMS)[number]["icon"], label: string) {
    return (
      <>
        <Icon aria-hidden="true" className="size-4.5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate">{label}</span>
      </>
    );
  }

  const groups: { id: string; heading: string | null; items: Item[] }[] = [
    {
      id: "cards",
      heading: t("cards"),
      items: results.cards.map((card) => ({
        id: `card-${card.id}`,
        run: () => {
          onLeave();
          open(card.id);
        },
        content: (
          <>
            <PlatformIcon
              platform={card.platform}
              title={platformName(card.platform)}
              className="size-4"
            />
            <span className="min-w-0 flex-1 truncate">{card.title}</span>
            {card.scheduled_date && card.scheduled_time ? (
              <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                {tCard("dateTime", {
                  date: formatCardDate(card.scheduled_date, locale, todayLocal()),
                  time: formatTime(card.scheduled_time, locale),
                })}
              </span>
            ) : null}
            <StageBadge status={card.status} />
          </>
        ),
      })),
    },
    {
      id: "actions",
      heading: t("actions"),
      items: results.actions.map((action) => ({
        id: action.id,
        run: () => {
          if (action.id === "theme") {
            setTheme(dark ? "light" : "dark");
            onClose();
            return;
          }
          onLeave();
          open("new");
        },
        content: option(action.icon, action.label),
      })),
    },
    {
      id: "pages",
      heading: t("goTo"),
      items: results.pages.map((page) => ({
        id: page.id,
        run: () => {
          if (sessionWatch.hold()) return;
          onLeave();
          router.push(page.href);
        },
        content: option(page.icon, page.label),
      })),
    },
  ];
  const { createTitle } = results;
  if (createTitle !== null) {
    groups.push({
      id: "create",
      heading: null,
      items: [
        {
          id: "create",
          run: () => {
            onLeave();
            open("new", { title: createTitle.slice(0, LIMITS.title) });
          },
          content: option(PlusIcon, t("create", { title: createTitle })),
        },
      ],
    });
  }

  const items = groups.flatMap((g) => g.items);
  const current = Math.min(active, Math.max(items.length - 1, 0));
  const optionId = (id: string) => `${listId}-${id}`;
  const activeId = items[current] ? optionId(items[current].id) : undefined;

  useEffect(() => {
    // No primeiro item, volta ao topo para o nome do grupo aparecer.
    if (current === 0) list.current?.scrollTo({ top: 0 });
    else if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId, current]);

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActive(moveIndex(current, event.key === "ArrowDown" ? 1 : -1, items.length));
    } else if (event.key === "Enter") {
      event.preventDefault();
      items[current]?.run();
    }
  }

  return (
    <>
      <div className="flex h-14 shrink-0 items-center gap-2.5 border-b pr-2 pl-4.5">
        <SearchIcon aria-hidden="true" className="size-4.5 shrink-0 text-muted-foreground" />
        <input
          autoFocus
          type="text"
          role="combobox"
          aria-label={t("title")}
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeId}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="go"
          placeholder={t("placeholder")}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:pointer-fine:text-[15px]"
        />
        {/* No celular a busca ocupa a tela toda: sem Esc nem fundo para tocar. */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={common("close")}
          className="sm:hidden"
          onClick={onClose}
        >
          <CloseIcon aria-hidden="true" />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {createTitle !== null ? (
          <p role="status" className="px-2.5 py-6 text-center wrap-anywhere text-muted-foreground">
            {t("empty", { query: createTitle })}
          </p>
        ) : null}
        <div ref={list} id={listId} role="listbox" aria-label={t("title")}>
          {groups.map((group) =>
            group.items.length === 0 ? null : (
              <div
                key={group.id}
                role="group"
                aria-labelledby={group.heading ? optionId(`group-${group.id}`) : undefined}
              >
                {group.heading ? (
                  <div
                    id={optionId(`group-${group.id}`)}
                    className="px-2.5 pt-2 pb-1 text-[13px] font-medium text-muted-foreground"
                  >
                    {group.heading}
                  </div>
                ) : null}
                {group.items.map((item) => (
                  <div
                    key={item.id}
                    id={optionId(item.id)}
                    role="option"
                    aria-selected={optionId(item.id) === activeId}
                    className="flex h-10 cursor-pointer items-center gap-2.5 rounded-sm px-2.5 text-sm aria-selected:bg-accent aria-selected:text-accent-foreground max-sm:h-11"
                    // O foco fica no campo: as setas e o Enter continuam valendo.
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseMove={() => setActive(items.findIndex((i) => i.id === item.id))}
                    onClick={item.run}
                  >
                    {item.content}
                  </div>
                ))}
              </div>
            ),
          )}
        </div>
      </div>
    </>
  );
}
