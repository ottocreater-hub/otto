/**
 * "Salvar como modelo" e "Criar a próxima semana": a falha que chega depois de a pessoa fechar a caixa vira aviso.
 * Sem DOM nos testes: o componente é chamado direto, com os hooks falsos.
 */
import { Children, isValidElement, type FormEvent, type ReactElement, type ReactNode } from "react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SaveTemplateForm } from "@/components/studio/card-template";
import type { ContentSeries } from "@/lib/series/model";
import { WeekDialog } from "./week-dialog";

const fake = vi.hoisted(() => ({
  cleanups: [] as (() => void)[],
  send: vi.fn(),
  createSeriesWeek: vi.fn(),
  reload: vi.fn(),
}));

vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useState: (initial: unknown) => [typeof initial === "function" ? initial() : initial, vi.fn()],
  useRef: (current: unknown) => ({ current }),
  useEffect: (effect: () => void | (() => void)) => {
    const cleanup = effect();
    if (cleanup) fake.cleanups.push(cleanup);
  },
}));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));
vi.mock("next-intl", () => ({
  useLocale: () => "pt-BR",
  useTranslations: () => (key: string, values?: { name?: string }) =>
    values?.name ? `${key}:${values.name}` : key,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/auth/use-unsaved-work", () => ({ useUnsavedWork: vi.fn() }));
vi.mock("@/lib/series/card-template-save", () => ({
  cardTemplateSaver: () => ({ form: () => ({ send: fake.send, seen: vi.fn() }) }),
}));
vi.mock("@/components/studio/cards-provider", () => ({
  useCards: () => ({ cards: [], createSeriesWeek: fake.createSeriesWeek, reload: fake.reload }),
}));
vi.mock("@/lib/series/week", () => ({
  planNextWeek: () => ({ start: "2027-01-04", end: "2027-01-10", days: [], rows: [{}] }),
}));

type Props = {
  children?: ReactNode;
  disabled?: boolean;
  onClick?: () => Promise<void>;
};

/** O botão que envia a semana: o único com `onClick` e `disabled`. */
function submitButton(node: ReactNode): ReactElement<Props> | undefined {
  for (const child of Children.toArray(node)) {
    if (!isValidElement<Props>(child)) continue;
    if (child.props.onClick && child.props.disabled !== undefined) return child;
    const found = submitButton(child.props.children);
    if (found) return found;
  }
  return undefined;
}

beforeEach(() => {
  fake.cleanups.length = 0;
  vi.clearAllMocks();
});

describe("salvar como modelo", () => {
  async function save({ closeBeforeAnswer }: { closeBeforeAnswer: boolean }) {
    const form = SaveTemplateForm({
      card: { title: "Meu roteiro", hook: "Oi", script: "" },
      onClose: vi.fn(),
    }) as ReactElement<{ onSubmit: (e: FormEvent) => Promise<void> }>;
    const sending = form.props.onSubmit({ preventDefault: vi.fn() } as unknown as FormEvent);
    if (closeBeforeAnswer) for (const cleanup of fake.cleanups) cleanup();
    await sending;
  }

  it.each([
    ["failed", "error"],
    ["unconfirmed", "unconfirmed"],
    ["limit", "limit"],
  ])("com a caixa já fechada, avisa a falha (%s)", async (reason, text) => {
    fake.send.mockResolvedValue({ ok: false, reason });
    await save({ closeBeforeAnswer: true });
    expect(toast.error).toHaveBeenCalledWith("templateName:Meu roteiro", { description: text });
  });

  it("com a caixa aberta, o erro fica nela, sem aviso", async () => {
    fake.send.mockResolvedValue({ ok: false, reason: "failed" });
    await save({ closeBeforeAnswer: false });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("com a caixa já fechada, o sucesso continua avisando", async () => {
    fake.send.mockResolvedValue({ ok: true, row: {} });
    await save({ closeBeforeAnswer: true });
    expect(toast).toHaveBeenCalledWith("saved");
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe("criar a próxima semana", () => {
  async function create({ closeBeforeAnswer }: { closeBeforeAnswer: boolean }) {
    const dialog = WeekDialog({
      open: true,
      series: { name: "Terças" } as ContentSeries,
      template: null,
      onClose: vi.fn(),
      onCloseFocus: vi.fn(),
    }) as ReactElement<{ children: ReactNode; onOpenChange: (open: boolean) => void }>;
    const sending = submitButton(dialog.props.children)!.props.onClick!();
    if (closeBeforeAnswer) dialog.props.onOpenChange(false);
    await sending;
  }

  beforeEach(() => {
    fake.createSeriesWeek.mockResolvedValue(null);
  });

  it.each([
    ["error", [] as unknown[]],
    ["unconfirmed", null],
  ])("com a caixa já fechada, avisa a falha (%s)", async (text, reread) => {
    fake.reload.mockResolvedValue(reread);
    await create({ closeBeforeAnswer: true });
    expect(toast.error).toHaveBeenCalledWith("week · Terças", { description: text });
  });

  it("com a caixa aberta, o erro fica nela, sem aviso", async () => {
    fake.reload.mockResolvedValue([]);
    await create({ closeBeforeAnswer: false });
    expect(toast.error).not.toHaveBeenCalled();
  });
});
