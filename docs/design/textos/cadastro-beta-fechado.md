# Texto do cadastro no beta fechado e da lista de espera

**Status:** texto final da Marina (14/12/2026), alinhado com o plano semana 1 §7.13. Quem não tem convite pede acesso por uma **lista de espera dentro do Dino**. A opção de e-mail de contato foi descartada.
**Onde entra:**
- Tela de cadastro (`/signup`), quando o gancho recusa o e-mail (`state.code === "beta_closed"`, §7.12 e §7.13).
- Página pública `/waitlist` (grupo `(marketing)`).
- Landing: o `WaitlistForm` substitui o `HeroUrlForm` no herói e no CTA final enquanto o beta for fechado.

**Quem implementa:** Júlia (B1.6: action `joinWaitlist`, textos fixos em constante) e Pedro (P-waitlist: telas).

---

## 1. A frase da recusa (`/signup`)

> Dino is in private beta, so sign-ups are invite-only for now. [Join the waitlist](/waitlist) and we'll email you when there's a spot.

- "Join the waitlist" é um link para `/waitlist`, dentro da frase. **Sem e-mail na URL**: a pessoa digita de novo na página da lista.
- Vira o novo `BETA_CLOSED_ERROR`. A tela monta o link quando `state.code === "beta_closed"`. Se for mais simples, a constante guarda as três partes (antes do link, texto do link, depois do link).
- `BETA_CONTACT_EMAIL` e a frase "Email us at …" saem do código.

## 2. Textos do formulário (`WaitlistForm`)

São os mesmos textos na página `/waitlist` e na landing.

| Item | Texto |
|---|---|
| Rótulo do campo | "Email" (visível em `/waitlist`; na landing, `aria-label="Email"`) |
| Placeholder | "you@example.com" |
| Botão | "Join the waitlist" / "Joining…" |
| **Sucesso** (`WAITLIST_DONE`, sempre igual) | "You're on the list. We'll email you when there's a spot for you." |
| Erro: campo vazio | "Enter your email address." (o mesmo do schema de auth) |
| Erro: e-mail inválido (zod ou `22023` do banco) | "Enter a valid email address." (o mesmo do schema de auth) |
| Erro: limite de tentativas | "Too many attempts. Please wait a few minutes and try again." (o mesmo `RATE_LIMIT_ERROR`) |
| Erro: falha inesperada | "We couldn't add you to the list. Please try again." |
| Linha de privacidade (abaixo do formulário) | "We'll only use your email to tell you when your spot is ready." |

O campo isca `website` não tem texto visível. Ele fica fora da tela, com `aria-hidden`, e não entra na árvore de acessibilidade.

### Página `/waitlist`

| Item | Texto |
|---|---|
| `<title>` | "Join the waitlist · Dino" |
| Título | "Join the waitlist" |
| Descrição | "Dino is in private beta. Leave your email and we'll let you know when there's a spot for you." |
| Rodapé | "Got an invite? **Create an account**" → `/signup` · "Already have an account? **Log in**" → `/login` |

### Landing (beta fechado)

| Lugar | Hoje | No beta fechado |
|---|---|---|
| Herói: formulário | `HeroUrlForm` ("Check my app") | `WaitlistForm` ("Join the waitlist") |
| Herói: linha abaixo do formulário | "Only test apps you own or have permission to test." | "Dino is in private beta. We'll email you when there's a spot." |
| CTA final: formulário | `HeroUrlForm` | `WaitlistForm` |
| Nav, botão da direita | "Check my app" → `#top` | "Sign up" → `/signup` (para quem tem convite). "Log in" continua |
| Menu mobile, botão | "Check my app" | "Sign up" → `/signup` |

O título, o subtítulo e o resto da landing não mudam.

## 3. Regras

- **Resposta sempre igual** (§7.13, regra 1): o mesmo `WAITLIST_DONE` para e-mail novo, repetido, já na lista, já com conta, com o teto do banco atingido, e quando a isca vem preenchida. Nunca "You're already on the list" nem "You already have access".
- **Erros só para o que a pessoa pode corrigir** (formato do e-mail, excesso de tentativas) ou para uma falha nossa. Nada que dependa de o e-mail existir em algum lugar.
- **Texto fixo.** Nunca mostrar a mensagem do Supabase. A action mapeia pelo código.
- **Não falar do e-mail digitado** na frase da recusa. Ela fala do produto, não da pessoa. O fato de a recusa aparecer só para quem está fora da lista é o risco aceito no §7.12.
- **Sem e-mail na URL**, nem do `/signup` para o `/waitlist`.
- A promessa "we'll email you" **fica** (decisão do dono, 15/12): ele avisa cada aprovado à mão (§7.13, "Como o dono aprova", passo 3), com o modelo [email-aprovacao-beta.md](email-aprovacao-beta.md).
- Os textos ficam numa constante (ex.: `lib/waitlist/constants.ts`), como os de auth.

## 4. Visual (Pedro)

### 4.1 Recusa no `/signup`

```
┌──────────────────────────────────────────┐
│ 🎟  Dino is in private beta, so sign-ups │
│     are invite-only for now. Join the    │
│     waitlist and we'll email you when    │
│     there's a spot.                      │
└──────────────────────────────────────────┘
              ↑ "Join the waitlist" sublinhado, leva a /waitlist
```

- `Alert` padrão (não `destructive`), ícone `ticket` (lucide), `role="status"`, no lugar dos outros avisos do formulário ([01-auth.md](../telas/01-auth.md) §3). Sem vermelho: a pessoa não errou nada.
- Link interno (`next/link`, sem `target`): `font-medium text-foreground underline underline-offset-4`.
- O campo de e-mail continua preenchido. A senha é limpa, como nos outros erros.

### 4.2 Página `/waitlist`

- Grupo `(marketing)`, portanto sempre escura. Usa a nav da landing e, abaixo, um bloco centralizado `mx-auto max-w-[440px] pt-40 pb-24 text-center`:
  - `DinoMascot` pose `hero` (`dino-hero`), `size-28 mx-auto`;
  - título `font-display text-4xl font-semibold tracking-[-0.03em] mt-6`;
  - descrição `mt-3 text-muted-foreground`;
  - `WaitlistForm` na variante "stacked" (§4.4), `mt-8`;
  - linha de privacidade `mt-3 text-sm text-muted-foreground`;
  - rodapé com os dois links `mt-8 text-sm text-muted-foreground`, links em `font-medium text-foreground underline-offset-4 hover:underline`.

### 4.3 Landing

- **Variante "pill"** (§4.4) no mesmo lugar e no mesmo tamanho do `HeroUrlForm` ([02-landing.md](../telas/02-landing.md) §2): `InputGroup h-14 rounded-full`, ícone `mail` à esquerda e o botão `cta` "Join the waitlist" com `arrow-right` à direita. Abaixo de `sm`, o botão desce para `w-full`, como no `HeroUrlForm`.
- A linha abaixo do formulário troca para o texto do beta (tabela do §2). Ela fica `mt-3 text-sm text-muted-foreground` e é ligada ao campo por `aria-describedby`.
- A digitação animada do placeholder não se aplica ao e-mail. O placeholder é fixo.
- Nav: "Sign up" usa `Button variant="outline" size="lg" className="rounded-full"`. O verde fica reservado para o formulário da lista.

### 4.4 `WaitlistForm`: estados

- **Variantes:** `pill`, para a landing (campo e botão juntos, `h-14`), e `stacked`, para `/waitlist` (`Field` com `FieldLabel` "Email", `Input` h-10, botão `size="xl" w-full` abaixo).
- **Pendente:** botão desabilitado com `Spinner` e "Joining…".
- **Erro de campo:** `FieldError` abaixo do campo, `text-destructive`, `role="alert"`. É o único vermelho, porque é algo que a pessoa corrige.
- **Limite de tentativas e falha inesperada:** texto `text-sm text-muted-foreground` abaixo do formulário, `role="status"`, sem vermelho.
- **Sucesso:** o formulário inteiro dá lugar a um bloco com `role="status"` e a mesma altura aproximada, para a página não pular:

```
   ┌────┐
   │ ✓  │  You're on the list. We'll email you
   └────┘  when there's a spot for you.
```

  Tile `size-10 rounded-full bg-primary/15 text-primary` com `circle-check size-5`, e o texto `text-base text-foreground`. Na landing, alinhado ao centro. Sem confete nem som.
