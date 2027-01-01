/**
 * Aba de Séries e métrica de Números mudam só o endereço. Pelo roteador, a tela seria pedida ao servidor, e com a
 * sessão encerrada isso leva ao login por cima do que ainda não foi salvo.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NumbersView } from "./numbers/numbers-view";
import { SeriesView } from "./series/series-view";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
const page = vi.hoisted(() => ({ path: "", query: "" }));
const change = vi.hoisted(() => ({ to: (() => {}) as (value: string) => void }));
const control = vi.hoisted(
  () =>
    ({
      children,
      onValueChange,
    }: {
      children?: ReactNode;
      onValueChange?: (v: string) => void;
    }) => {
      if (onValueChange) change.to = onValueChange;
      return children ?? null;
    },
);

vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => page.path,
  useSearchParams: () => new URLSearchParams(page.query),
}));
vi.mock("next-intl", () => ({
  useLocale: () => "pt-BR",
  useTranslations: () => {
    const t = (key: string) => key;
    t.rich = (key: string) => key;
    return t;
  },
}));
vi.mock("@/components/ui/tabs", () => ({
  Tabs: control,
  TabsContent: () => null,
  TabsList: () => null,
  TabsTrigger: () => null,
  TOUCH_TABS_LIST: "",
  TOUCH_TABS_TRIGGER: "",
}));
vi.mock("@/components/ui/select", () => ({
  Select: control,
  SelectContent: () => null,
  SelectItem: () => null,
  SelectTrigger: () => null,
  SelectValue: () => null,
}));
vi.mock("@/components/studio/cards-provider", () => ({
  useCards: () => ({
    cards: [{ id: "1", status: "published", platform: "tiktok", views: 10 }],
    state: "ready",
    refresh: vi.fn(),
  }),
}));
vi.mock("@/components/studio/series/use-library", () => {
  const list = () => ({ rows: [], state: "ready", retry: vi.fn() });
  return { useSeriesList: list, useTemplateList: list };
});
vi.mock("@/components/studio/series/templates", () => ({ useTemplateLookup: () => () => null }));
vi.mock("@/components/studio/series/series-tab", () => ({
  SeriesTab: () => null,
  useSeriesOverlay: () => ({ show: vi.fn() }),
}));
vi.mock("@/components/studio/series/templates-tab", () => ({
  TemplatesTab: () => null,
  useTemplateOverlay: () => ({ show: vi.fn() }),
}));

const history = { pushState: vi.fn(), replaceState: vi.fn() };

beforeEach(() => {
  vi.stubGlobal("window", { history });
  vi.clearAllMocks();
});
afterEach(() => vi.unstubAllGlobals());

describe.each([
  {
    name: "aba de Séries",
    view: <SeriesView />,
    path: "/series",
    query: "",
    value: "templates",
    href: "/series?tab=templates",
  },
  {
    name: "aba de volta para Séries",
    view: <SeriesView />,
    path: "/series",
    query: "tab=templates",
    value: "series",
    href: "/series",
  },
  {
    name: "métrica de Números",
    view: <NumbersView />,
    path: "/numbers",
    query: "card=1",
    value: "likes",
    href: "/numbers?card=1&by=likes",
  },
])("$name", ({ view, path, query, value, href }) => {
  it("muda o endereço sem chamar o roteador", () => {
    Object.assign(page, { path, query });
    renderToStaticMarkup(view);
    change.to(value);
    expect(history.replaceState).toHaveBeenCalledExactlyOnceWith(null, "", href);
    expect(history.pushState).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });
});
