/**
 * As caixas de Séries não podem desmontar quando a lista vai para erro ou carregando: o texto digitado some.
 * Sem DOM nos testes, confere o que o React usa para manter o estado: a caixa no mesmo lugar, do mesmo tipo e
 * com a mesma chave nas três situações da lista.
 */
import { Fragment, type ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { SeriesFormDialog } from "./series-form-dialog";
import { SeriesTab } from "./series-tab";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("@/components/studio/cards-provider", () => ({ useCards: () => ({ reload: vi.fn() }) }));
vi.mock("@/lib/series/store", () => ({ seriesTable: {} }));
vi.mock("./confirm-dialog", () => ({ ConfirmDialog: () => null }));
vi.mock("./screen-parts", () => ({ ListSkeleton: () => null, LoadError: () => null }));
vi.mock("./series-form-dialog", () => ({ SeriesFormDialog: () => null }));
vi.mock("./series-list", () => ({ SeriesList: () => null, seriesMenuId: (id: string) => id }));
vi.mock("./templates", () => ({ useTemplateLookup: () => () => null }));
vi.mock("./week-dialog", () => ({ WeekDialog: () => null }));

type Props = Parameters<typeof SeriesTab>[0];

function formSlot(listState: "loading" | "error" | "ready") {
  const tree = SeriesTab({
    series: { rows: [], state: listState },
    templates: { rows: [], state: "ready" },
    state: { overlay: { kind: "form", key: 7, row: null }, open: true },
    fallbackFocus: () => null,
  } as unknown as Props) as ReactElement<{ children: (ReactElement | null)[] }>;
  expect(tree.type).toBe(Fragment);
  const index = tree.props.children.findIndex((c) => c?.type === SeriesFormDialog);
  return { index, key: tree.props.children[index]?.key };
}

describe("SeriesTab", () => {
  it("a ficha aberta continua no lugar com a lista em erro, carregando e pronta", () => {
    const ready = formSlot("ready");
    expect(ready.index).toBeGreaterThanOrEqual(0);
    expect(formSlot("error")).toEqual(ready);
    expect(formSlot("loading")).toEqual(ready);
  });
});
