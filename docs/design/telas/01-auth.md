# 01 · Autenticação

**Rotas:** `/login`, `/signup`, `/forgot-password`, `/reset-password` (grupo `(auth)`)
**Situação:** a lógica já está pronta na `main` (Server Actions, `useActionState`, `field`, mensagens genéricas). **Esta spec é uma passada visual.** Não mude actions, validação nem fluxo de redirect. Mantenha os nomes de arquivo e de componente que já existem.
**Pré-requisito:** [00-fundacao.md](00-fundacao.md) seções 1 a 4.2 (fontes, tokens, `Button size="xl"`, `Input` 40 px, `Wordmark` com `DinoMark`).

---

## 1. Layout comum: `app/(auth)/layout.tsx`

### Desktop (`lg` para cima): tela dividida

```
┌──────────────────────────────────┬──────────────────────────────────┐
│ [◉ dino]                         │ ┌──────────────────────────────┐ │
│                                  │ │  (painel escuro, glow verde) │ │
│                                  │ │                              │ │
│        Log in                    │ │        [ DinoMascot hero ]   │ │
│        Welcome back. Pick up…    │ │                              │ │
│                                  │ │  You built it with AI.       │ │
│        Email                     │ │  Let Dino break it first.    │ │
│        [______________________]  │ │                              │ │
│        Password   Forgot pass?   │ │  Real browser · Real         │ │
│        [______________________]  │ │  evidence · Fix prompts      │ │
│                                  │ │                              │ │
│        [        Log in        ]  │ │                              │ │
│                                  │ │                              │ │
│     New to Dino? Create account  │ └──────────────────────────────┘ │
│                                  │                                  │
└──────────────────────────────────┴──────────────────────────────────┘
        coluna do formulário               painel da marca (sempre escuro)
```

- Wrapper: `<div className="grid min-h-svh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">`.
- **Coluna do formulário:** `<main className="flex flex-col px-5 py-5 md:px-8 md:py-6">`
  - Topo: `<Wordmark />` (tamanho `md`, `href="/"`).
  - Centro: `<div className="flex flex-1 flex-col justify-center py-10"><div className="mx-auto w-full max-w-[400px]">{children}</div></div>`.
  - Rodapé (opcional, deixe o espaço): `text-xs text-muted-foreground text-center`. Fica vazio até existirem as páginas de Termos e Privacidade.
- **Painel da marca:** `<aside aria-hidden="true" className="dark hidden lg:block p-3">`
  - Caixa interna: `relative h-full overflow-hidden rounded-3xl border bg-background text-foreground flex flex-col items-center justify-center px-10 text-center`.
  - Brilho: `div` absoluto `pointer-events-none absolute left-1/2 top-[38%] size-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(47_191_98/0.22),transparent)] blur-2xl`.
  - Mascote: `<DinoMascot pose="hero" className="relative w-64 xl:w-72 h-auto" />` (decorativo, `sizes="288px"`).
  - Claim: `mt-8 font-display text-4xl xl:text-5xl font-semibold tracking-[-0.04em] leading-[1.05] max-w-[14ch]`: "You built it with AI. Let Dino break it first."
  - Linha de apoio: `mt-5 flex flex-wrap justify-center gap-x-3 gap-y-1 text-sm text-muted-foreground`, com 3 itens separados por `·`: "Real browser", "Real evidence", "Fix prompts you can paste".
  - Como é `aria-hidden`, nada de link ou botão aqui.

### Mobile (abaixo de `lg`)

```
┌─────────────────────────┐
│ [◉ dino]                │  ← h-14, px-5
│                         │
│ Log in                  │  ← começa ~40px abaixo
│ Welcome back. Pick up…  │
│                         │
│ Email                   │
│ [_____________________] │
│ Password  Forgot pass?  │
│ [_____________________] │
│                         │
│ [        Log in       ] │
│                         │
│ New to Dino? Create…    │
└─────────────────────────┘
```
- O painel some (`hidden lg:block`). O mascote não aparece no mobile, para o formulário caber sem rolagem em 375×667.
- O bloco central usa `justify-start pt-6` no mobile e `lg:justify-center lg:pt-0`, para o teclado do celular não empurrar o título para fora.

---

## 2. Cabeçalho das telas: troque o `Card` por `AuthHeading`

Hoje cada página usa `Card`/`CardHeader`. Na tela dividida o card vira caixa dentro de caixa. Troque por um cabeçalho simples (`components/auth/auth-heading.tsx`):

```tsx
<header className="mb-8 flex flex-col gap-2">
  <h1 className="font-display text-[28px] leading-9 font-semibold tracking-[-0.03em]">{title}</h1>
  <p className="text-[15px] text-muted-foreground">{description}</p>
</header>
```
- `CardContent` vira `<div className="flex flex-col gap-4">`.
- `CardFooter` vira `<p className="mt-8 text-center text-sm text-muted-foreground">`, com o link em `font-medium text-foreground hover:underline underline-offset-4`.
- Os `fallback` do `Suspense` continuam iguais (reserva de altura, sem spinner).

---

## 3. Campos e botões (todas as telas)

| Elemento | Spec |
|---|---|
| `FieldGroup` | `gap-5` |
| `FieldLabel` | Padrão do shadcn (`text-sm font-medium`) |
| `Input` | 40 px (já ajustado na fundação). `placeholder` só no e-mail: "you@example.com" |
| Senha | Componente novo `PasswordInput` (abaixo) |
| `FieldDescription` | `text-[13px]` |
| `FieldError` | Padrão (`text-destructive`), `role="alert"` vem do componente |
| Submit | `Button size="xl" className="w-full mt-2"`; carregando: `<Spinner data-icon="inline-start" />` + texto atual ("Logging in…") |
| Link "Forgot password?" | Já existe; manter `text-sm text-muted-foreground hover:text-foreground` |

### `PasswordInput` (`components/auth/password-input.tsx`)
`InputGroup` (40 px, `h-10`) com `InputGroupInput` + `InputGroupAddon align="inline-end"` contendo `InputGroupButton size="icon-xs"`:
- Ícone `eye` / `eye-off`, `aria-label` "Show password" / "Hide password", `aria-pressed`.
- O botão é `type="button"` e não pode enviar o formulário.
- Repasse todas as props atuais do `Input` (`name`, `autoComplete`, `minLength`, `aria-*`, `id`).

### `FormMessage` e `LinkErrorNotice`
Mantenha os componentes e troque só o visual, usando `Alert`:

| Caso | Visual |
|---|---|
| Erro (`status: "error"`) | `Alert variant="destructive"` + ícone `circle-alert`, só `AlertDescription` |
| Excesso de tentativas (mensagem `RATE_LIMIT_ERROR`) | `Alert` padrão + ícone `clock`. Não é culpa do usuário: sem vermelho |
| Link inválido/expirado | `Alert variant="destructive"` + ícone `link-2-off` |

---

## 4. Telas

### 4.1 Login (`/login`)

| Item | Texto |
|---|---|
| `<title>` | "Log in · Dino" |
| Título | "Log in" |
| Descrição | "Welcome back. Pick up where you left off." |
| Campos | "Email", "Password" (+ link "Forgot password?" na mesma linha do rótulo) |
| Botão | "Log in" / "Logging in…" |
| Rodapé | "New to Dino? **Create an account**" → `/signup` |
| Erro de credencial | "Invalid email or password." (já existe; não revela se o e-mail existe) |
| E-mail não confirmado | "Please confirm your email first. Check your inbox for the confirmation link." (já existe) |

Se a URL tiver `?next=`, o link do rodapé leva junto: `/signup?next=…` (só se o signup já aceitar; senão, ignore).

### 4.2 Cadastro (`/signup`)

| Item | Texto |
|---|---|
| `<title>` | "Create account · Dino" |
| Título | "Create your account" |
| Descrição | "Let Dino try to break your app before your users do." (troca "another agent" por "Dino": o mascote é a marca) |
| Campos | "Email", "Password" com dica "At least 8 characters." |
| Botão | "Create account" / "Creating account…" |
| Rodapé | "Already have an account? **Log in**" → `/login` |
| Erro | "We couldn't create your account. Please try again." (já existe) |
| E-mail fora da lista do beta (`signup_not_allowed`) | Texto e visual em [`textos/cadastro-beta-fechado.md`](../textos/cadastro-beta-fechado.md): `Alert` padrão com ícone `ticket`, sem vermelho, com o link "Join the waitlist" para `/waitlist` (sem o e-mail na URL) |

Sem botões de Google/GitHub no MVP. Se entrarem depois, ficam **acima** dos campos, com `FieldSeparator` "or".

### 4.3 "Check your inbox" (sucesso do cadastro e do esqueci a senha)

Hoje o sucesso aparece como uma mensagem dentro do card. Troque pelo componente `CheckInbox` (`components/auth/check-inbox.tsx`), que **substitui o cabeçalho e o formulário**. Para isso, o `AuthHeading` passa a ser renderizado dentro do `SignUpForm` e do `ForgotPasswordForm` (os títulos continuam vindo das próprias páginas como props).

```
   ┌────┐
   │ ✉✓ │   ← tile 48px
   └────┘
   Check your inbox
   We sent a confirmation link to
   ana@example.com. It can take a minute
   to arrive. Check your spam folder if
   you don't see it.

   [ Back to log in ]      ← outline, xl, w-full
   Wrong email? Start over ← link
```

- Tile: `flex size-12 items-center justify-center rounded-xl bg-accent text-accent-foreground`, ícone `mail-check size-6`.
- Título: mesmo estilo do `AuthHeading`, `mt-6`. Use `role="status"` no wrapper, para o leitor de tela anunciar.
- E-mail em `font-medium text-foreground break-all`.
- Botão: `Button variant="outline" size="xl" className="w-full mt-8" asChild` → `<Link href="/login">`.
- "Start over": `Button variant="link"` que volta ao estado inicial (recarrega `/signup` ou `/forgot-password`).

| Caso | Texto do corpo |
|---|---|
| Cadastro | "We sent a confirmation link to **{email}**. It can take a minute to arrive. Check your spam folder if you don't see it." |
| Esqueci a senha | "If an account exists for **{email}**, we sent a link to choose a new password. It can take a minute to arrive." |

O texto do "esqueci a senha" **nunca** diz que a conta existe.

### 4.4 Esqueci a senha (`/forgot-password`)

| Item | Texto |
|---|---|
| Acima do título | `Button variant="ghost" size="sm" asChild` com `arrow-left`: "Back to log in" → `/login`, `-ml-2.5 mb-6` |
| Título | "Reset your password" |
| Descrição | "Enter your email and we'll send you a link to choose a new password." |
| Campo | "Email" |
| Botão | "Send reset link" / "Sending…" |
| Link expirado (`?error=link_expired`) | "That link is invalid or has expired. Please request a new one." |
| Sucesso | `CheckInbox` (4.3) |

Sem rodapé (o "Back to log in" já está no topo).

### 4.5 Nova senha (`/reset-password`)

| Item | Texto |
|---|---|
| Título | "Choose a new password" |
| Descrição | "Pick something you haven't used before." |
| Campos | "New password" (dica "At least 8 characters."), "Confirm new password". Os dois com `PasswordInput` |
| Botão | "Set new password" / "Saving…" |
| Sucesso | Redirect atual para o dashboard + `toast.success("Password updated.")` disparado na chegada (ex.: `?updated=1` lido num client component pequeno, que depois limpa a query) |

---

## 5. Logout e header do app
O `LogoutButton` continua como está (usa `window.location.assign('/login')`). O visual dele vive no menu do usuário, ver [03-dashboard.md](03-dashboard.md) seção 1.

---

## 6. Aceite visual (Helena testa)

- [ ] Em 1280 e 1440: tela dividida, painel escuro à direita mesmo no tema claro, mascote nítido (sem serrilhado) e sem fundo branco em volta.
- [ ] Em 375×667: o formulário de login cabe inteiro sem rolar; não há painel nem mascote; nada rola na horizontal.
- [ ] Tema claro e escuro: coluna do formulário segue o sistema; o painel é sempre escuro.
- [ ] Todos os inputs com 40 px e o submit com 44 px; texto do botão verde em `#06230F` (nunca branco).
- [ ] Tab: Wordmark → campos → "Forgot password?" → olho da senha → submit → link do rodapé. Foco visível em todos.
- [ ] O botão do olho não envia o formulário e anuncia "Show password"/"Hide password".
- [ ] Erro de login não diz se o e-mail existe; "check your inbox" do esqueci a senha também não.
- [ ] Excesso de tentativas aparece sem vermelho.
- [ ] Painel da marca tem `aria-hidden` e não recebe foco.
