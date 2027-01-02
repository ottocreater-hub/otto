/**
 * O formulário de senha manda em `account` a conta que o abriu, e ela não muda se o servidor redesenhar a página já com
 * outra conta. Sem DOM nos testes: o componente é chamado direto, e o `useState` falso guarda o valor entre os desenhos.
 */
import { Children, isValidElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PasswordForm, ResetPasswordForm } from "./reset-password-form";
import { createPassword, resetPassword } from "@/lib/auth/actions";
import { initialFormState } from "@/lib/auth/form-state";

const mounted = vi.hoisted(() => ({
  state: undefined as { value: unknown } | undefined,
  action: undefined as ((previous: unknown, formData: FormData) => Promise<unknown>) | undefined,
  arrival: "chegada-1",
}));

vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useState: (initial: unknown) => {
    mounted.state ??= { value: initial };
    return [mounted.state.value, vi.fn()];
  },
  useActionState: (action: typeof mounted.action, initial: unknown) => {
    mounted.action = action;
    return [initial, vi.fn(), false];
  },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ bfcacheId: mounted.arrival }) }));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("@/components/auth/use-field-error", () => ({ useFieldErrorText: () => () => "" }));
vi.mock("@/lib/auth/actions", () => ({ createPassword: vi.fn(), resetPassword: vi.fn() }));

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

beforeEach(() => {
  mounted.state = undefined;
});

describe.each([
  ["redefinir", false],
  ["criar", true],
])("formulário de senha (%s)", (_, create) => {
  /** O envio como o formulário faz, com a action do servidor falhando do jeito pedido. */
  function submit(failure: Error) {
    vi.mocked(create ? createPassword : resetPassword).mockRejectedValueOnce(failure);
    PasswordForm({ account: "conta-a", create });
    return mounted.action!(initialFormState, new FormData());
  }

  it("internet caída vira aviso próprio no formulário", async () => {
    await expect(submit(new TypeError("Failed to fetch"))).resolves.toEqual({
      status: "error",
      code: "network",
    });
  });

  it("não engole os outros erros, como o redirect de quando a senha é salva", async () => {
    const redirect = new Error("NEXT_REDIRECT");
    await expect(submit(redirect)).rejects.toBe(redirect);
  });

  it("manda a conta que o abriu, mesmo depois de redesenhado com outra", () => {
    expect(sentAccount(PasswordForm({ account: "conta-a", create }))).toBe("conta-a");
    expect(sentAccount(PasswordForm({ account: "conta-b", create }))).toBe("conta-a");
  });

  it("começa do zero a cada chegada à tela, e só nela", () => {
    const draw = (account: string) => ResetPasswordForm({ account, create });
    mounted.arrival = "chegada-1";
    const first = draw("conta-a");
    expect(first.type).toBe(PasswordForm);
    expect(draw("conta-b").key).toBe(first.key);
    mounted.arrival = "chegada-2";
    expect(draw("conta-b").key).not.toBe(first.key);
  });
});
