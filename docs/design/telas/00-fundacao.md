# 00 · Fundação: tema, componentes e mapas de status

Tudo aqui é pré-requisito das outras specs. Faça nesta ordem: assets (1), tema (2), ajustes no shadcn (3), componentes do Dino (4). Os mapas da seção 5 ficam num arquivo só, para nenhuma tela inventar rótulo ou cor.

---

## 1. Assets: o que copiar e para onde

| Origem (`docs/design/mascote/…`) | Destino (`apps/web/…`) | Observação |
|---|---|---|
| `icone/favicon.ico` | `src/app/favicon.ico` | Substitui o atual. 16/32/48 px |
| `icone/dino-icon.svg` | `src/app/icon.svg` | O Next gera o `<link rel="icon">` sozinho |
| `icone/png/apple-touch-icon-180.png` | `src/app/apple-icon.png` | |
| `icone/png/icon-192.png`, `icon-512.png`, `icon-maskable-512.png` | `public/brand/` | Para um `manifest.ts` futuro (não é da semana 1) |
| `icone/dino-mark.svg` | Não copie o arquivo: transforme em componente `DinoMark` (seção 4.1) | |
| `poses/dino-*.webp` (6 arquivos) | `public/brand/` | Use sempre o `.webp`. O `.png` fica como fonte |

Não use `proposta-*.png` nem `poses/_original/` no produto. São só referência.

---

## 2. Tema

### 2.1 `src/app/globals.css`
1. Mantenha os 3 `@import` atuais (`tailwindcss`, `tw-animate-css`, `shadcn/tailwind.css`) e o `@custom-variant dark`.
2. Substitua os blocos `:root`, `.dark` e `@theme inline` pelos da **seção 7 do [marca-e-design-system.md](../marca-e-design-system.md)**, com estes acréscimos no `@theme inline`:

```css
  /* O radix-nova usa font-heading em CardTitle etc. */
  --font-heading: var(--font-display);

  /* Brilho do CTA (só landing, tema escuro) */
  --shadow-glow: 0 0 0 1px rgb(61 214 114 / 0.25), 0 8px 40px -8px rgb(61 214 114 / 0.45);

  /* Assinaturas de movimento do Dino */
  --animate-dino-bob: dino-bob 0.9s var(--ease-dino) infinite alternate;
  --animate-dino-blink: dino-blink 4s steps(1) infinite;
  --animate-caret: caret 1s steps(1) infinite;

  @keyframes dino-bob { from { transform: translateY(0) } to { transform: translateY(-6px) } }
  @keyframes dino-blink { 0%, 96% { transform: scaleY(1) } 97%, 99% { transform: scaleY(0.1) } }
  @keyframes caret { 50% { opacity: 0 } }
```

3. No `@layer base`, acrescente:

```css
  h1, h2 { @apply font-display text-balance; }
  a { @apply underline-offset-4; }
  ::selection { @apply bg-dino-200 text-dino-950; }
```

### 2.2 Fontes (`src/app/layout.tsx`)
- Troque `Geist` e `Geist_Mono` pelas 4 fontes do brand doc (Bricolage Grotesque, Figtree, JetBrains Mono, Fredoka), com `display: "swap"`.
- `<html lang="en" suppressHydrationWarning className={`${bricolage.variable} ${figtree.variable} ${mono.variable} ${fredoka.variable} h-full antialiased`}>`.
- `<body className="min-h-full flex flex-col bg-background text-foreground font-sans">`.

### 2.3 Claro e escuro
- Adicione `components/theme-provider.tsx` (client) com `next-themes`: `attribute="class"`, `defaultTheme="system"`, `enableSystem`, `disableTransitionOnChange`. Envolva o `{children}` do layout raiz e coloque o `<Toaster />` (sonner) dentro dele.
- **Landing sempre escura:** o layout `(marketing)` envolve tudo em `<div className="dark min-h-svh bg-background text-foreground" style={{ colorScheme: "dark" }}>`. Não há troca de tema na landing.
- **Auth e app** seguem o sistema. A troca manual fica em Configurações (spec 07).
- Painéis que são escuros nos dois temas (painel do mascote na auth, bloco de prompt da landing) usam o mesmo truque: um wrapper com `className="dark"`.
- Atenção: com `@custom-variant dark (&:is(.dark *))`, o elemento que **tem** a classe `.dark` não recebe os `dark:`. Ele só recebe as variáveis. Use as cores por token (`bg-background`), não por `dark:`.

### 2.4 Metadata
- `metadata.title`: `{ template: "%s · Dino", default: "Dino · QA for apps built with AI" }`.
- `metadata.description`: "Paste your app's URL. Dino clicks around like a real user and hands you the bugs, the proof, and a prompt to fix each one."
- `viewport.themeColor`: `[{ media: "(prefers-color-scheme: light)", color: "#FAFAF7" }, { media: "(prefers-color-scheme: dark)", color: "#0B0E0C" }]`.

---

## 3. Ajustes nos componentes shadcn (radix-nova)

O radix-nova é compacto (botão de 32 px, badge de 20 px). O Dino precisa de alvos maiores em formulários e na landing. **Altere só o que está listado.**

### 3.1 `Button` (`components/ui/button.tsx`)
Acrescente 2 tamanhos e ajuste o hover do `default`:

| Mudança | Classes |
|---|---|
| `variant.default` (trocar) | `bg-primary text-primary-foreground hover:bg-dino-600 dark:hover:bg-dino-300 active:bg-dino-700 dark:active:bg-dino-400` |
| `variant.link` (trocar) | `text-link underline-offset-4 hover:underline` |
| `size.xl` (novo) | `h-11 gap-2 rounded-[var(--radius-md)] px-5 text-[15px] has-data-[icon=inline-start]:pl-4 has-data-[icon=inline-end]:pr-4 [&_svg:not([class*='size-'])]:size-4.5` |
| `size.cta` (novo) | `h-12 gap-2 rounded-full px-6 text-base font-semibold [&_svg:not([class*='size-'])]:size-5` |

Uso:

| Onde | Tamanho |
|---|---|
| Submit de formulário (auth, novo projeto), CTA de estado vazio | `xl` |
| Landing (nav: `lg` + `rounded-full`; herói e CTA final: `cta`) | `lg` / `cta` |
| Ações de cabeçalho de página no app ("New project", "Run scan") | `lg` |
| Ações em linha (tabelas, cards, "Copy") | `default` ou `sm` |
| Só ícone | `icon` / `icon-sm`, sempre com `aria-label` |

Botão com carregamento: `<Spinner data-icon="inline-start" />` + texto no gerúndio ("Logging in…") e `disabled`. Nunca troque o texto por só o spinner.

### 3.2 `Input`
- Troque `h-8` por `h-10` e `px-2.5` por `px-3` na classe base. Todos os campos do Dino têm 40 px.
- Mantenha `text-base md:text-sm` (evita zoom no iPhone).

### 3.3 `Badge`
Acrescente variantes (cores da seção 3 do brand doc). Elas também mudam o formato para um retângulo de 24 px, mais legível que a pílula de 20 px:

```ts
critical:     "h-6 rounded-md px-2 bg-sev-critical text-sev-critical-fg",
high:         "h-6 rounded-md px-2 bg-sev-high text-sev-high-fg",
medium:       "h-6 rounded-md px-2 bg-sev-medium text-sev-medium-fg",
low:          "h-6 rounded-md px-2 bg-sev-low text-sev-low-fg",
info:         "h-6 rounded-md px-2 bg-sev-info text-sev-info-fg",
passed:       "h-6 rounded-md px-2 bg-status-passed text-status-passed-fg",
skipped:      "h-6 rounded-md px-2 bg-status-skipped text-status-skipped-fg",
inconclusive: "h-6 rounded-md px-2 bg-status-inconclusive text-status-inconclusive-fg",
neutral:      "h-6 rounded-md px-2 bg-secondary text-secondary-foreground",
```

O ícone dentro do badge fica `size-3.5` (sobrescreve o `size-3!` da base com `[&>svg]:size-3.5!` nessas variantes).

### 3.4 Componentes shadcn a instalar
`pnpm dlx shadcn@latest add` (na pasta `apps/web`):

`alert`, `accordion`, `checkbox`, `collapsible`, `dialog`, `alert-dialog`, `dropdown-menu`, `empty`, `input-group`, `item`, `progress`, `scroll-area`, `select`, `sheet`, `skeleton`, `spinner`, `table`, `tabs`, `toggle-group`, `tooltip`, `avatar`.

Já existem: `badge`, `button`, `card`, `field`, `input`, `label`, `separator`, `sonner`.

### 3.5 `Card`
Padrão do app: `rounded-xl border bg-card` (já é o do shadcn). No tema claro, acrescente `shadow-sm`; no escuro, sem sombra (`dark:shadow-none`). Landing usa `rounded-2xl`.

---

## 4. Componentes do Dino

Pasta `components/brand/` para marca e `components/scan/` para status e relatório.

### 4.1 `DinoMark` (`components/brand/dino-mark.tsx`)
- SVG inline com o conteúdo de `docs/design/mascote/icone/dino-mark.svg` (copie os paths, `viewBox="40 116 432 352"`).
- Props: `className` (o tamanho vem por classe, ex.: `size-7`), `blink?: boolean`.
- `aria-hidden="true"` sempre (o texto ao lado diz "dino").
- Com `blink`, envolva os 2 olhos num `<g className="origin-center [transform-box:fill-box] animate-dino-blink motion-reduce:animate-none">`.

### 4.2 `Wordmark` (atualizar `components/wordmark.tsx`)
O Pedro já tem o componente; mantenha a API (`className`, `href`) e troque o conteúdo:

```
[DinoMark size-7] dino
```
- `<Link>` com `inline-flex items-center gap-2 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50`.
- Texto: `font-logo text-[22px] leading-none font-semibold tracking-[-0.01em] text-foreground`.
- Prop nova `size?: "sm" | "md" | "lg"`: `sm` = mark `size-6` + texto 18 px; `md` (padrão) = `size-7` + 22 px; `lg` = `size-10` + 32 px.
- `aria-label="Dino home"` quando `href="/"`, `"Dino dashboard"` quando `href="/dashboard"`.

### 4.3 `DinoMascot` (`components/brand/dino-mascot.tsx`)
- `next/image` com `src={`/brand/dino-${pose}.webp`}`, `width={800} height={800}`, `sizes` adequado a cada uso, `priority` só no herói da landing.
- Props: `pose`, `className` (tamanho por classe: `size-40`, `w-64 h-auto`…), `decorative?: boolean` (padrão `true` → `alt=""`).
- Animações opcionais: `pose="scanning"` recebe `animate-dino-bob motion-reduce:animate-none` por padrão.

| `pose` | Uso | `alt` quando não decorativo |
|---|---|---|
| `hero` | Landing, painel da auth | "Dino, a baby dinosaur, looking through a magnifying glass" |
| `empty` | Estados vazios | "Dino sitting next to an empty box" |
| `scanning` | Scan em andamento (`queued` a `analyzing`) | "Dino sniffing around with a magnifying glass" |
| `found-bug` | Relatório com achados / check `failed` | "Dino pointing at a bug with a magnifying glass" |
| `couldnt-test` | Scan `failed`, check `inconclusive` | "Dino holding an unplugged cable" |
| `no-issues` | Relatório sem achados | "Dino giving a thumbs up" |

**Regra fixa:** `found-bug` nunca aparece quando o Dino não conseguiu testar, e `couldnt-test` nunca aparece num bug do app.

### 4.4 `PageHeader` (`components/page-header.tsx`)
```
[eyebrow opcional]                        [actions]
Title (h1)
description
```
- Wrapper: `flex flex-col gap-4 md:flex-row md:items-end md:justify-between pb-6`.
- `eyebrow`: `text-sm font-medium text-muted-foreground` (ex.: breadcrumb "Projects / my-app").
- Título: `font-display text-[28px] leading-9 md:text-4xl md:leading-10 font-semibold tracking-[-0.03em]`.
- Descrição: `mt-1 text-[15px] text-muted-foreground max-w-[60ch]`.
- `actions`: `flex gap-2`; no mobile os botões ficam `w-full` se forem 1 só.

### 4.5 `EmptyState` (sobre o `Empty` do shadcn)
```
        [DinoMascot size-36 md:size-44]
             Title
     Description (max 44ch)
          [Primary action]
```
- `Empty` com `className="border border-dashed rounded-xl py-12 md:py-16"`.
- `EmptyMedia` contém o `DinoMascot` (sem `variant="icon"`).
- `EmptyTitle`: `font-display text-xl font-semibold tracking-[-0.02em]`.
- `EmptyDescription`: `text-muted-foreground`.
- `EmptyContent`: botão `size="xl"`.

### 4.6 Badges de status (`components/scan/status-badges.tsx`)
Três componentes finos sobre `Badge`, todos lendo os mapas da seção 5:
- `SeverityBadge({ severity })`
- `TestStatusBadge({ status })`
- `ScanStatusBadge({ status })`: nos estados em andamento, o ícone é um `Spinner` (`size-3.5`).

Sempre ícone + texto. Nada de só cor.

### 4.7 `CopyPromptBlock` (`components/scan/copy-prompt-block.tsx`)
```
┌───────────────────────────────────────────────┐
│ Fix prompt                    [⧉ Copy prompt] │ ← header 44px, border-b
├───────────────────────────────────────────────┤
│ The sign up button on /signup returns a 500   │ ← mono 13/20, pre-wrap
│ error after submitting a valid email…         │   max-h-64 com scroll
└───────────────────────────────────────────────┘
```
- Base: `Card` com `rounded-xl bg-muted/60 gap-0 py-0 overflow-hidden`.
- Header: `flex items-center justify-between px-4 h-11 border-b`. Título `text-sm font-medium`, com ícone `wand-sparkles` `size-4 text-muted-foreground`.
- Botão: `Button variant="outline" size="sm"` com ícone `copy`; após copiar, ícone `check` e texto "Copied" por 2 s, e `toast.success("Copied. Paste it into Cursor or Claude Code.")`.
- Corpo: `<pre className="font-mono text-[13px] leading-5 whitespace-pre-wrap break-words p-4 max-h-64 overflow-auto">`. Texto puro.
- Se `navigator.clipboard` falhar: `toast.error("Couldn't copy. Select the text and copy it manually.")`.

### 4.8 `UrlText` (`components/scan/url-text.tsx`)
URLs e caminhos sempre em `font-mono text-[13px] break-all`. Para URL longa em linha única: `truncate` + `Tooltip` com a URL inteira. Link externo: `target="_blank" rel="noopener noreferrer nofollow"` + ícone `arrow-up-right size-3.5`.

### 4.9 `HttpWarning`
Aviso para URL `http://` (decisão D5). `Alert` com ícone `lock-open`, classes `border-sev-medium-fg/30 bg-sev-medium text-sev-medium-fg`:
- Título: "This address isn't secure (HTTP)"
- Texto: "Dino can still test it, but your users' browsers will warn them. Use https:// if your app supports it."

---

## 5. Mapas (arquivo único `lib/ui/labels.ts`)

### 5.1 Status do scan (`scan_status`)

| Valor | Rótulo do badge | Badge | Ícone | Pose | Frase (cabeçalho da execução) |
|---|---|---|---|---|---|
| `queued` | "Queued" | `neutral` | `Spinner` | `scanning` | "In line. Dino is putting on its glasses." |
| `validating` | "Checking URL" | `neutral` | `Spinner` | `scanning` | "Checking the URL and what we're allowed to test." |
| `running` | "Running" | `neutral` | `Spinner` | `scanning` | "Dino is sniffing around your app…" |
| `analyzing` | "Analyzing" | `neutral` | `Spinner` | `scanning` | "Sorting what we found. Facts first, guesses never." |
| `completed` | "Completed" | `outline` | `circle-check-big` | depende do resultado (06) | depende do resultado (06) |
| `failed` | "Couldn't test" | `inconclusive` | `unplug` | `couldnt-test` | "Dino couldn't test your app." (sem dizer de quem é a culpa: o apoio por código fica na tela de falha, §5.7) |
| `cancelled` | "Cancelled" | `skipped` | `circle-slash` | nenhuma | "Scan cancelled. Nothing was changed on your site." |

Estados ativos (bloqueiam "Run scan"): `queued`, `validating`, `running`, `analyzing`.

### 5.2 Status do check (`test_status`)

| Valor | Rótulo | Badge | Ícone |
|---|---|---|---|
| `passed` | "Passed" | `passed` | `circle-check` |
| `failed` | "Failed" | `critical` | `circle-x` |
| `skipped` | "Not run" | `skipped` | `circle-minus` |
| `inconclusive` | "Couldn't check" | `inconclusive` | `unplug` |

`failed` = **o app** respondeu com erro (vermelho). `inconclusive` = **o Dino** não conseguiu verificar (roxo). Nunca troque.

### 5.3 Severidade (`finding_severity`)

| Valor | Rótulo | Badge | Ícone | Ordem |
|---|---|---|---|---|
| `critical` | "Critical" | `critical` | `octagon-alert` | 1 |
| `high` | "High" | `high` | `triangle-alert` | 2 |
| `medium` | "Medium" | `medium` | `circle-alert` | 3 |
| `low` | "Low" | `low` | `info` | 4 |
| `info` | "Info" | `info` | `message-circle` | 5 |

### 5.4 Categoria (`test_category`)

| Valor | Rótulo | Ícone |
|---|---|---|
| `navigation` | "Navigation" | `compass` |
| `auth` | "Sign up & login" | `key-round` |
| `form` | "Forms" | `text-cursor-input` |
| `responsive` | "Mobile layout" | `smartphone` |
| `ux` | "Usability" | `mouse-pointer-click` |
| `console_network` | "Errors & network" | `terminal` |

Nome do check `navigation/initial_load`: "Page loads".

### 5.5 Status do achado (`finding_status`) e origem

| Valor | Rótulo | Badge |
|---|---|---|
| `new` | (sem badge) | |
| `resolved` | "Resolved" | `passed` |
| `ignored` | "Ignored" | `skipped` |
| `unconfirmed` | "Unconfirmed" | `outline` |

| `source` | Rótulo | Ícone | Texto do tooltip |
|---|---|---|---|
| `rule` | "Observed" | `eye` | "Dino saw this happen during the test." |
| `ai` | "AI suggestion" | `sparkles` | "An AI read the evidence and suggested this. Double-check before fixing." |

Confiança (`confidence` 0–1), mostrada como texto, nunca como porcentagem solta:
- `≥ 0.8`: "High confidence"
- `0.5–0.79`: "Medium confidence"
- `< 0.5`: "Low confidence"

### 5.6 Erros da API → mensagem

| Código | Mensagem | Onde aparece |
|---|---|---|
| `invalid_url` | "That doesn't look like a website address. Use the full URL, like https://myapp.com." | `FieldError` do campo URL |
| `target_blocked` | "Dino can't test this address. Local, private and internal addresses are blocked for safety." | `FieldError` do campo URL |
| `scan_already_active` | "You already have a scan running. Wait for it to finish or cancel it first." | `Alert` acima do botão + link "View running scan" |
| `daily_scan_limit` | "You've reached the limit of 10 scans in 24 hours. Try again a bit later." | `Alert` acima do botão |
| `project_not_found` / `not_found` | "We couldn't find that. It may have been deleted." | Página `not-found` do grupo `(app)` |
| `scan_not_cancellable` | "This scan already finished, so there's nothing to cancel." | `toast.info` |
| outro / rede | "Something went wrong on our side. Please try again." | `toast.error` ou `Alert` |

Os `Alert` desses erros usam `variant="destructive"` **só** para erro de entrada do usuário (`invalid_url`). `scan_already_active` e `daily_scan_limit` não são erro do usuário: use `Alert` padrão com ícone `info`.

### 5.7 Motivo de scan `failed` (`scans.error_code`)
Sempre sob o título "Dino couldn't test your app" e sempre roxo:

O motivo vem do mapa único `SCAN_ERROR_MESSAGES` (`packages/shared/src/scan-errors.ts`). A frase de apoio fica logo abaixo do título e depende de quem é o problema. Traduções em [textos/i18n/erros-de-scan.md](../textos/i18n/erros-de-scan.md).

| Código | Frase de apoio | Motivo |
|---|---|---|
| `target_blocked` | "This isn't a bug in your app. For safety, Dino only visits public web addresses." | "The address you entered points somewhere Dino isn't allowed to test." |
| `invalid_target` | "This isn't a bug in your app. Check the address saved in this project." | "The address you entered isn't a web address Dino can test." |
| `timeout` | "This is on our side, not a bug in your app." | "Dino ran out of time before the test could finish." |
| `worker_lost` | "This is on our side, not a bug in your app." | "Dino's test stopped unexpectedly before it could finish." (novo, 15/12: tira o jargão "worker". Exige migration nova do sweep) |
| `internal_error` e nulo | "This is on our side, not a bug in your app." | "Something went wrong on Dino's side while running this test." |

Em `target_blocked` e `invalid_target`, "Try again" sai e a ação principal é "Back to project": tentar de novo falha igual e conta no limite diário.

Linha fixa abaixo do motivo: "Nothing on your site was changed."

> Pergunta aberta (Fernando/Júlia): hoje o `request_scan` conta **todos** os scans de 24 h no limite de 10, inclusive os `failed` por culpa do Dino. Se passar a ignorá-los, acrescente "It didn't count toward your daily limit." Até lá, não prometa isso.
