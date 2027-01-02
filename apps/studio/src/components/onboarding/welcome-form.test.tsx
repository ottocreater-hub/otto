/**
 * As boas-vindas mandam em `account` a conta que abriu a tela, mesmo que o servidor a redesenhe já com outra. Sem DOM
 * nos testes: o componente é chamado direto, e o `useState` falso guarda os valores entre os desenhos.
 */
import { Children, isValidElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WelcomeForm } from "./welcome-form";

const mounted = vi.hoisted(() => ({
  slots: [] as unknown[],
  next: 0,
  effects: [] as (() => void)[],
  state: { error: false } as { error: boolean; otherAccount?: true },
}));

vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useState: (initial: unknown) => {
    const slot = mounted.next++;
    if (!(slot in mounted.slots)) mounted.slots[slot] = initial;
    return [mounted.slots[slot], vi.fn()];
  },
  useRef: (current: unknown) => ({ current }),
  useEffect: (effect: () => void) => void mounted.effects.push(effect),
  useActionState: () => [mounted.state, vi.fn(), false],
}));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("@/components/studio/card-editor", () => ({ LAST_PLATFORM_KEY: "rede" }));
vi.mock("@/lib/onboarding/actions", () => ({ finishOnboarding: vi.fn() }));

type InputProps = { type?: string; name?: string; value?: string; children?: ReactNode };

/** O valor do campo oculto `account` no formulário desenhado. */
function sentAccount(node: ReactNode): string | undefined {
  for (const child of Children.toArray(node)) {
    if (!isValidElement<InputProps>(child)) continue;
    const { type, name, value, children } = child.props;
    if (child.type === "input" && type === "hidden" && name === "account") return value;
    const found = sentAccount(children);
    if (found !== undefined) return found;
  }
  return undefined;
}

const assign = vi.fn();

function draw(account: string) {
  mounted.next = 0;
  mounted.effects = [];
  const tree = WelcomeForm({ account });
  mounted.effects.forEach((effect) => effect());
  return tree;
}

beforeEach(() => {
  mounted.slots = [];
  mounted.state = { error: false };
  vi.stubGlobal("window", { location: { assign } });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("formulário das boas-vindas", () => {
  it("manda a conta que o abriu, mesmo depois de redesenhado com outra", () => {
    expect(sentAccount(draw("conta-a"))).toBe("conta-a");
    expect(sentAccount(draw("conta-b"))).toBe("conta-a");
    expect(assign).not.toHaveBeenCalled();
  });

  it("com outra conta na sessão, carrega Hoje do zero", () => {
    mounted.state = { error: false, otherAccount: true };
    draw("conta-a");
    expect(assign).toHaveBeenCalledWith("/today");
  });
});
