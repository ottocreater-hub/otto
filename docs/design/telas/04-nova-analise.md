# 04 · Nova análise (novo projeto)

**Rota:** `/projects/new` (grupo `(app)`). Aceita `?url=` vindo da landing (preenche o campo).
**Pré-requisito:** [00-fundacao.md](00-fundacao.md).
**Regras de dados:** `name` 1–100 caracteres; `base_url` até 2048, `http://` ou `https://` (D5: HTTP aceito nas portas 80/443, com aviso); `base_url` **não muda depois** (outra URL = outro projeto e nova confirmação); `authorization_statement_version = 'v1'` obrigatório.

Na semana 1 "nova análise" = criar o projeto e já pedir o primeiro scan. Não há perfil de teste para escolher ainda: a "configuração básica" da spec aparece como texto (o que será e o que não será testado), não como opções.

---

## 1. Layout

### Desktop (`lg`+): formulário + painel de escopo
```
Dashboard / New project
Check a new app
Dino opens your app in a real browser and reports what it finds.

┌ Form (Card) ────────────────────────────┐  ┌ What Dino will do ───────────┐
│ App URL                                 │  │ [Dino scanning, w-28]        │
│ [🔗 https://my-saas.lovable.app       ] │  │                              │
│ The public address of your app.         │  │ ✓ Open the page in Chrome    │
│                                         │  │ ✓ Record status, redirects…  │
│ Project name                            │  │ ✓ Save a screenshot (masked) │
│ [my-saas                              ] │  │                              │
│ Only you see this.                      │  │ Not yet                      │
│                                         │  │ – Follow links, forms, mobile│
│ ┌─────────────────────────────────────┐ │  │                              │
│ │ ☐ I own this app or have explicit   │ │  │ Never                        │
│ │   permission to test it.            │ │  │ ⊘ Real payments, messages,   │
│ │   Not a guarantee or security audit.│ │  │   deleting data              │
│ │   Learn more                        │ │  │ ⊘ Logging in to real accounts│
│ └─────────────────────────────────────┘ │  └──────────────────────────────┘
│                                         │
│ The URL can't be changed later.         │
│ [Cancel]              [Start scan →]    │
└─────────────────────────────────────────┘
```
- `PageHeader`: eyebrow = breadcrumb "Dashboard / New project" (`Link` em "Dashboard"); título "Check a new app"; descrição "Dino opens your app in a real browser and reports what it finds."
- Grade: `grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start`.
- Formulário: `Card` com `CardContent className="p-5 md:p-6"`. Painel: `Card className="bg-muted/40 lg:sticky lg:top-24"`.

### Mobile
- Uma coluna. O painel de escopo vem **depois** do formulário, recolhido: `Collapsible` com gatilho `Button variant="ghost" className="w-full justify-between"` "What will Dino test?" + `chevron-down`. Fechado por padrão.
- Botões do rodapé em coluna invertida: "Start scan" `w-full` em cima, "Cancel" `variant="ghost" w-full` embaixo.

---

## 2. Formulário (Server Action + `useActionState` + `field`, igual à auth)

`FieldGroup className="gap-6"`:

### 2.1 URL
- `Field` > `FieldLabel htmlFor="url"` "App URL".
- `InputGroup className="h-10"` com `InputGroupAddon` (`link`, `size-4`) + `InputGroupInput id="url" name="url" type="url" inputMode="url" autoComplete="url" required maxLength={2048} placeholder="https://your-app.com" className="font-mono text-sm"`.
- `FieldDescription`: "The public address of your app, like https://my-app.lovable.app."
- Normalização no cliente ao sair do campo (`onBlur`): sem esquema → acrescenta `https://`; remove espaços nas pontas. A validação de verdade é do servidor.
- Se o valor começar com `http://`: mostrar `HttpWarning` (fundação 4.9) logo abaixo do campo. Não bloqueia.
- Erros do servidor (`FieldError`): `invalid_url` e `target_blocked` (textos em fundação 5.6).

### 2.2 Nome do projeto
- `FieldLabel htmlFor="name"` "Project name". `Input id="name" name="name" required maxLength={100}`.
- Preenchimento automático: quando a URL é válida e o nome está vazio (ou ainda é o automático), use o host sem `www.` e sem o domínio de topo da plataforma: `my-saas.lovable.app` → `my-saas`; `acme.com` → `acme`. O usuário pode editar.
- `FieldDescription`: "Only you see this."

### 2.3 Autorização (obrigatória)
- Bloco no padrão "card de escolha" do shadcn. O link "Learn more" fica **fora** do `FieldLabel` (um link dentro do rótulo marcaria o checkbox ao ser clicado):
```tsx
<div className="rounded-xl border p-4 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-accent/60">
  <Field orientation="horizontal" data-invalid={...}>
    <Checkbox id="authorized" name="authorized" required aria-describedby="authorized-desc" />
    <FieldContent>
      <FieldLabel htmlFor="authorized">
        <FieldTitle>I own this app or have explicit permission to test it.</FieldTitle>
      </FieldLabel>
      <FieldDescription id="authorized-desc">
        Dino finds bugs, but it can't promise your app is bug-free and isn't a security audit.{" "}
        <LearnMore />
      </FieldDescription>
    </FieldContent>
  </Field>
</div>
```
- **Textos aprovados para o beta (14/12/2026):** rótulo, descrição, erro e "Learn more" vêm exatamente de [`docs/design/textos/autorizacao-v1.md`](../textos/autorizacao-v1.md). Não mude nenhuma palavra; qualquer mudança vira `v2`. Envie `authorization_statement_version=v1` em `input hidden`.
- `LearnMore`: `Button variant="link"` "Learn more" (`type="button"`, `h-auto p-0 align-baseline`) que abre o texto longo num `Popover` no desktop e num `Sheet side="bottom"` no mobile, sem sair da página.
- Erro se não marcado: "Please confirm you're allowed to test this app."

### 2.4 Rodapé do formulário
- `Separator className="my-2"`.
- Aviso: `flex gap-2 text-sm text-muted-foreground` com `lock` `size-4`: "The URL can't be changed later. To test a different address, create a new project."
- Botões `flex justify-end gap-2`: "Cancel" (`Button variant="ghost" size="xl" asChild` → `/dashboard`) e "Start scan" (`Button size="xl"` + `arrow-right` `data-icon="inline-end"`; pendente: `Spinner` + "Starting…").
- **Ao enviar:** cria o projeto e pede o scan. Sucesso → redirect para `/scans/{scanId}`.
- Se o projeto foi criado mas o scan não (ex.: `scan_already_active`, `daily_scan_limit`): redirect para `/projects/{id}` com o aviso do erro lá (ver 05 §1.4). Nunca deixe o usuário no formulário com o projeto já criado, senão ele cria um duplicado.

### 2.5 Mensagens gerais (`FormMessage`, topo do formulário)
| Código | Visual |
|---|---|
| erro genérico | `Alert variant="destructive"`: "Something went wrong on our side. Please try again." |
| `daily_scan_limit` / `scan_already_active` antes de criar | `Alert` padrão + `info`, textos da fundação 5.6 |

---

## 3. Painel "What Dino will do"

Título `CardTitle className="font-display text-lg"`: "What Dino will do". Mascote `DinoMascot pose="scanning" className="w-24"` no `CardAction` (só desktop).

Três listas (`ul className="space-y-2.5 text-sm"`), cada uma com subtítulo `text-xs font-medium uppercase tracking-wider text-muted-foreground mt-5 mb-2.5`:

| Subtítulo | Ícone dos itens | Itens (semana 1) |
|---|---|---|
| "Checks in this scan" | `circle-check` `text-status-passed-fg` | "Open your page in a real Chrome browser" · "Record the status code, redirects and load time" · "Collect console errors and failed requests" · "Save a screenshot with password, email and card fields masked" |
| "Coming soon" | `circle-dashed` `text-muted-foreground` | "Following links to other pages" · "Sign up, login and forms" · "Mobile and tablet layouts" |
| "Dino never" | `ban` `text-muted-foreground` | "Makes payments or sends real messages" · "Deletes or changes your data" · "Logs in to real or production accounts" |

Rodapé do painel: `text-xs text-muted-foreground`: "Dino identifies itself as DinoBot, so you can allow it in your firewall." e "Screenshots are deleted after 30 days."

Quando os checks da semana 2+ chegarem, os itens passam de "Coming soon" para "Checks in this scan". **A lista deve vir de uma constante** (`lib/ui/scan-scope.ts`), para o painel e o "not tested" do relatório nunca discordarem.

---

## 4. Estados

| Estado | Comportamento |
|---|---|
| Chegou com `?url=` | Campo preenchido (normalizado), nome automático, foco no checkbox de autorização |
| Sem `?url=` | Foco no campo de URL |
| Enviando | Todos os campos `disabled`, botão com `Spinner` |
| Erro de campo | Foco vai para o primeiro campo com erro; `aria-invalid` |
| Já existe projeto com a mesma URL | Permitido (a spec não proíbe). Sem aviso na semana 1 |

---

## 5. Aceite visual

- [ ] `?url=myapp.com` chega preenchido como `https://myapp.com`, com nome "myapp".
- [ ] `http://` mostra o aviso amarelo, sem bloquear.
- [ ] Não dá para enviar sem marcar a autorização; o erro é lido pelo leitor de tela.
- [ ] O texto da autorização é exatamente o da `v1`.
- [ ] Em 375 px: formulário primeiro, escopo recolhido depois, botão principal em largura total.
- [ ] O aviso "URL can't be changed later" aparece antes do botão.
