# 03 · Casca do app e Dashboard

**Rota:** `/dashboard` (grupo `(app)`). Tema segue o sistema.
**Pré-requisito:** [00-fundacao.md](00-fundacao.md).
**Dados:** `projects` do usuário (nome, `base_url`, `created_at`) e, para cada um, o último `scan` (status, `created_at`, `finished_at`, contagem de achados ou de checks por status).

---

## 1. Casca do app: `app/(app)/layout.tsx`

O `SessionGate` atual continua igual (lê a sessão dentro de `<Suspense>`, sem `"use cache"`). Muda só o header.

### Desktop
```
┌──────────────────────────────────────────────────────────────────────┐
│ [◉ dino]   Dashboard   Projects                 [+ New project] (AN)▾│  h-16
└──────────────────────────────────────────────────────────────────────┘
```
- `header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/65"`.
- Interno: `mx-auto flex h-16 w-full max-w-[1120px] items-center gap-6 px-5 md:px-8`.
- `<Wordmark href="/dashboard" />`.
- Navegação (`nav aria-label="Main"`, `hidden md:flex gap-1`): "Dashboard" (`/dashboard`). Na semana 1 é o único item; quando existir `/settings`, ele vai para o menu do usuário, não para cá. Link ativo: `Button variant="ghost" size="sm"` com `aria-current="page"` e `bg-muted text-foreground`; inativo `text-muted-foreground`.
- Direita (`ml-auto flex items-center gap-2`):
  - "New project": `Button size="lg"` com ícone `plus` → `/projects/new`. `hidden sm:inline-flex`.
  - Menu do usuário: `DropdownMenu`. Gatilho `Button variant="ghost" size="icon" className="rounded-full" aria-label="Account menu"` com `Avatar size-8` (`AvatarFallback` = 2 primeiras letras do e-mail, `bg-accent text-accent-foreground text-xs font-semibold`).
  - Conteúdo (`align="end" className="w-60"`): `DropdownMenuLabel` com o e-mail (`font-normal text-muted-foreground truncate`), `DropdownMenuSeparator`, "Settings" (ícone `settings`, só quando a spec 07 existir), "Theme" (`DropdownMenuSub` com `DropdownMenuRadioGroup`: "System", "Light", "Dark", via `next-themes`), `DropdownMenuSeparator`, "Log out" (ícone `log-out`). "Log out" chama a mesma lógica do `LogoutButton` (ex.: o `LogoutButton` passa a aceitar `asChild`/renderizar como `DropdownMenuItem`).

### Mobile (abaixo de `md`)
```
┌─────────────────────────┐
│ [◉ dino]       [+] (AN) │  h-14
└─────────────────────────┘
```
- `h-14`, `px-5`. Sem `nav` de links. "New project" vira `Button size="icon" aria-label="New project"` com `plus`.

### Conteúdo das páginas
- `<main className="mx-auto w-full max-w-[1120px] px-5 py-8 md:px-8 md:py-12">`.
- Toda página do app começa com `PageHeader` (fundação 4.4).

---

## 2. Dashboard

### 2.1 Desktop (com projetos)
```
Dashboard                                                [+ New project]
Your projects and their latest scans.

┌ Running now ─────────────────────────────────────────────────────────┐   ← só se houver scan ativo
│ [⟳ Running] my-saas · https://my-saas.lovable.app  Started 1 min ago │
│                                                   [View progress →] │
└──────────────────────────────────────────────────────────────────────┘

PROJECTS (3)
┌──────────────────────────────┐ ┌──────────────────────────────┐ ┌────
│ my-saas                    ⋯ │ │ todo-app                   ⋯ │ │
│ my-saas.lovable.app ↗        │ │ todo.replit.app ↗            │ │
│                              │ │                              │ │
│ Latest scan · 2 hours ago    │ │ Latest scan · yesterday      │ │
│ [● Completed]                │ │ [⚡ Couldn't test]            │ │
│ ■ 1 critical ■ 2 high …      │ │ Dino couldn't reach the app  │ │
│                              │ │                              │ │
│ [Run scan]  [View report →]  │ │ [Run scan] [View details →]  │ │
└──────────────────────────────┘ └──────────────────────────────┘ └────
```
- `PageHeader`: título "Dashboard", descrição "Your projects and their latest scans.", ação "New project" (`Button size="lg"`, `plus`).
- **Faixa "Running now"** (só com scan em `queued|validating|running|analyzing`): `Alert` com `className="border-primary/30 bg-accent text-accent-foreground"`, ícone `Spinner`. Texto: "**{project name}** is being scanned. Started {relative time}." Ação à direita: `Button variant="outline" size="sm"` "View progress" + `arrow-right` → `/scans/{id}`. Fica entre o header e a lista. `role="status"`.
- **Título da lista:** `h2 className="mb-4 text-sm font-medium text-muted-foreground"`: "Projects ({n})". (Não use a fonte display aqui.)
- **Grade:** `grid gap-4 md:grid-cols-2 lg:grid-cols-3`. Ordem: projeto com scan mais recente primeiro; sem scan, por `created_at desc`.

### 2.2 `ProjectCard` (`components/dashboard/project-card.tsx`)
- `Card className="gap-4 py-5"` com `CardHeader className="px-5"`, `CardContent className="px-5"`, `CardFooter className="px-5 gap-2"`.
- **Card inteiro clicável:** o `CardTitle` contém `<Link href="/projects/{id}" className="after:absolute after:inset-0">` (o `Card` ganha `relative`, e `hover:border-foreground/20 transition-colors`). Botões e links internos ficam `relative z-10` para continuarem clicáveis.
- `CardTitle`: `text-lg font-semibold tracking-[-0.01em] truncate` = `name`.
- `CardDescription`: `UrlText` do `base_url` sem `https://` (fundação 4.8), link externo.
- `CardAction`: `DropdownMenu` com gatilho `Button variant="ghost" size="icon-sm" aria-label="Project options"` (`ellipsis`). Itens: "Open project", "Copy URL", e (semana 3) "Delete project…" em `variant="destructive"`.
- **Bloco do último scan** (`CardContent`):
  - Linha 1: `text-xs text-muted-foreground`: "Latest scan · {relative time}".
  - Linha 2: `ScanStatusBadge`.
  - Linha 3, conforme o estado:

| Estado do último scan | Linha 3 |
|---|---|
| Nenhum scan | `text-sm text-muted-foreground`: "Not scanned yet." |
| Em andamento | `text-sm text-muted-foreground`: "Dino is on it…" |
| `completed` com achados (semana 2+) | Até 3 `SeverityBadge` com número, da mais grave para a menos: "1 Critical", "2 High". Se passar de 3 tipos: "+{n} more" em `text-xs text-muted-foreground` |
| `completed` sem achados | `text-sm text-muted-foreground`: "Nothing broke in the checks we ran." |
| `completed`, semana 1 (sem `findings`) | `TestStatusBadge` do check "Page loads" + o status HTTP em mono: `[Passed] 200` / `[Failed] 500` / `[Couldn't check]` |
| `failed` | `text-sm text-status-inconclusive-fg`: "Dino couldn't test this app." |
| `cancelled` | `text-sm text-muted-foreground`: "Scan cancelled." |

- **Rodapé:**
  - "Run scan": `Button variant="outline" size="sm"` com `play` (mesma ação do botão da página do projeto, ver 05 §1.3). Desabilitado quando há qualquer scan ativo do usuário, com `Tooltip` "You already have a scan running."
  - Link secundário à direita (`ml-auto`), `Button variant="ghost" size="sm"` + `arrow-right`: "View report" (`completed`), "View progress" (ativo), "View details" (`failed`/`cancelled`). Sem scan: não aparece.

### 2.3 Mobile
- `PageHeader` em coluna; o botão "New project" some (já está no header como ícone).
- Faixa "Running now": o botão vai para baixo do texto, `w-full`.
- Cards em 1 coluna, `gap-3`. Rodapé do card: "Run scan" e o link dividem a linha (`flex-1` cada).

### 2.4 Estado vazio (nenhum projeto)
```
┌ - - - - - - - - - - - - - - - - - - - - - ┐
│            [ Dino empty, size-44 ]         │
│               No scans yet                 │
│   Give Dino a URL to sniff around. It      │
│   takes about two minutes.                 │
│          [ + Add your first app ]          │
│   Only apps you own or may test.           │
└ - - - - - - - - - - - - - - - - - - - - - ┘
```
- `EmptyState` (fundação 4.5), `pose="empty"`.
- Título: "No scans yet". Descrição: "Give Dino a URL to sniff around." (Não ponha a duração enquanto não houver medição real; o esboço acima mostra onde ela entraria.)
- Botão: `Button size="xl"` com `plus`: "Add your first app" → `/projects/new`.
- Linha abaixo: `text-xs text-muted-foreground`: "Only test apps you own or have permission to test."
- O `PageHeader` continua (título + descrição), mas **sem** a ação "New project", para não haver dois CTAs iguais.

### 2.5 Carregando
- `app/(app)/dashboard/loading.tsx` ou `Suspense` com: `PageHeader` real (estático) + grade com 3 `Card` de esqueleto:
  - `Skeleton h-5 w-32` (nome), `Skeleton h-4 w-48` (URL), `Skeleton h-3 w-24 mt-4`, `Skeleton h-6 w-24 rounded-md`, `Skeleton h-7 w-full mt-2`.
- Mesma altura do card real (sem pulo de layout). Sem spinner de página inteira.

### 2.6 Erro ao carregar
- `app/(app)/dashboard/error.tsx` (client): dentro do `main`, `Alert` (sem `destructive`), ícone `cloud-off`:
  - Título: "We couldn't load your projects"
  - Texto: "This is on our side. Your projects and scans are safe."
  - `Button variant="outline" size="sm"` "Try again" → `reset()`.

---

## 3. Aceite visual

- [ ] Header fixo no topo ao rolar, com fundo translúcido; em 375 px só logo, `+` e avatar.
- [ ] Card inteiro leva ao projeto; "Run scan", o menu `⋯` e o link externo continuam funcionando sozinhos.
- [ ] Último scan `failed` aparece em roxo com "Couldn't test", nunca em vermelho.
- [ ] Com scan ativo: faixa "Running now" aparece e todos os "Run scan" ficam desabilitados com tooltip.
- [ ] Estado vazio com o Dino `empty` e um único CTA.
- [ ] Esqueleto com a mesma altura dos cards reais.
- [ ] Tab: logo → Dashboard → New project → avatar → cards (link do título → menu → Run scan → link).
