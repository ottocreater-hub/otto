# 05 · Página do projeto e execução do scan

**Rotas:** `/projects/[projectId]` e `/scans/[scanId]` enquanto o scan não terminou.
**Pré-requisito:** [00-fundacao.md](00-fundacao.md) (mapas 5.1, 5.6 e 5.7).
**Regras:** 1 scan ativo por usuário; até 10 scans em 24 h; polling de 3 s até o estado final; "Cancel" vale para `queued` (cancela na hora) e para `validating|running|analyzing` (pedido; o worker encerra em até 1 lease).

---

## 1. Página do projeto (`/projects/[projectId]`)

### 1.1 Desktop
```
Dashboard / my-saas
my-saas                                                  [▶ Run scan]
https://my-saas.lovable.app ↗  · Added Dec 14

┌ Latest scan ─────────────────────────────────────────────────────────┐
│ [● Completed]  2 hours ago · took 48s                                │
│ Page loads: [Passed] 200 · 1.2s · 2 console errors                   │
│                                                   [View report →]    │
└──────────────────────────────────────────────────────────────────────┘

Scan history
┌──────────────────────────────────────────────────────────────────────┐
│ Started            Status            Result              Duration    │
│ Today, 14:02       [● Completed]     [Passed] 200          48s    →  │
│ Today, 11:40       [⚡ Couldn't test] Dino couldn't test    1m 02s  → │
│ Yesterday, 18:20   [Cancelled]       —                      —      →  │
└──────────────────────────────────────────────────────────────────────┘
```
- `PageHeader`: eyebrow "Dashboard / {name}"; título = `name`; descrição = `UrlText` do `base_url` (link externo) + `· Added {date}` (`text-muted-foreground`); ação "Run scan" (`Button size="lg"` + `play`).
- **Card "Latest scan"** (`Card`, `CardHeader` com `CardTitle className="text-base"` "Latest scan"): mesmo conteúdo do bloco do `ProjectCard` (03 §2.2), com mais detalhe:
  - Linha 1: `ScanStatusBadge` + `text-sm text-muted-foreground` "{relative} · took {duration}".
  - Linha 2 (semana 1): "Page loads:" + `TestStatusBadge` + status HTTP mono + tempo de carga + "{n} console errors" quando `n > 0`.
  - `CardAction`: link igual ao do card do dashboard.
  - Se o último scan está ativo, este card vira o **mini progresso** (1.5).
- **Histórico:** `h2 className="mt-10 mb-4 font-display text-xl font-semibold"` "Scan history", depois `Card className="py-0 overflow-hidden"` com `Table`:
  - Colunas: "Started" (data relativa + `Tooltip` com data e hora completas), "Status" (`ScanStatusBadge`), "Result" (resumo de 1 linha, igual à linha 2 do card), "Duration" (`tabular-nums text-right`), coluna de seta (`chevron-right`, `sr-only` "Open scan").
  - Linha inteira clicável (`TableRow className="cursor-pointer"` + `Link` com `after:absolute after:inset-0` na primeira célula, `TableRow relative`).
  - Mais de 20 scans: botão "Show more" `variant="ghost" size="sm"` no rodapé (paginação por cursor; sem números de página).

### 1.2 Mobile
- "Run scan" sai do `PageHeader` e fica fixo no rodapé: `div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/90 backdrop-blur p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:hidden"` com `Button size="xl" className="w-full"`. O `main` ganha `pb-28 md:pb-12`.
- Histórico vira lista: cada scan é um `Item` (`variant="outline"`) com `ItemContent` (data + resumo) e `ItemActions` (`ScanStatusBadge` + `chevron-right`). Nada de `Table` em 375 px.

### 1.3 Botão "Run scan"
| Situação | Visual |
|---|---|
| Normal | `Button size="lg"` (`xl` no mobile) "Run scan" + `play` |
| Enviando | `Spinner` + "Starting…", `disabled` |
| Este projeto tem scan ativo | `disabled`, texto "Scan running", `Tooltip`: "Wait for the current scan to finish or cancel it." |
| Outro projeto tem scan ativo | `disabled`, `Tooltip`: "You already have a scan running in another project." + link "View it" abaixo do botão (`text-sm`) |
| Sucesso | redirect para `/scans/{id}` |
| Erro da API | Alert da seção 1.4, sem sair da página |

Um `disabled` com tooltip precisa de um wrapper focável (`<span tabIndex={0}>`) para o tooltip abrir no teclado.

### 1.4 Avisos no topo da página
Entre o `PageHeader` e o card, um `Alert` quando houver:
- `scan_already_active` / `daily_scan_limit` (de uma tentativa ou vindo da tela de novo projeto via `?error=`): textos da fundação 5.6, `Alert` padrão com ícone `info`. `scan_already_active` inclui o link "View running scan".
- Botão `Button variant="ghost" size="icon-sm" aria-label="Dismiss"` com `x` no canto.

### 1.5 Projeto sem scans
Não deve acontecer pelo fluxo (criar projeto já pede scan), mas trate: no lugar do card e do histórico, `EmptyState` `pose="empty"`, título "Not scanned yet", descrição "Run the first scan to see what Dino finds.", botão "Run scan" `size="xl"` (e o do header some).

### 1.6 Carregando / não encontrado / erro
- Carregando: `PageHeader` com `Skeleton` no título (`h-9 w-48`) e na URL (`h-4 w-64`); card `Skeleton h-28`; 3 linhas `Skeleton h-12` no histórico.
- `notFound()` → página `not-found` do grupo `(app)`: `EmptyState` `pose="empty"`, título "We couldn't find that", descrição "It may have been deleted, or the link is wrong.", botão "Back to dashboard". Vale também para `/scans/[scanId]`.
- Erro de carga: igual ao dashboard (03 §2.6).

---

## 2. Execução (`/scans/[scanId]` com status `queued|validating|running|analyzing`)

Uma página só para o scan: enquanto ativo, mostra o progresso; ao chegar a um estado final, troca no lugar pelo relatório (06), sem recarregar.

### 2.1 Desktop
```
Dashboard / my-saas / Scan
                                                                 [Cancel scan]
┌──────────────────────────────────────────────────────────────────────┐
│                                                                      │
│                    [ Dino scanning, w-48, balançando ]               │
│                                                                      │
│                  Dino is sniffing around your app…                   │
│               https://my-saas.lovable.app · Started 0:42             │
│                                                                      │
│   ● Queued ──── ● Checking URL ──── ◉ Running ──── ○ Analyzing        │
│                                                                      │
└──────────────────────────────────────────────────────────────────────┘

┌ Checks ──────────────────────────────────────────────────────────────┐
│ ⟳  Page loads                          Navigation        Running     │
│ ○  Links to other pages                Navigation        Not yet     │
│ ○  Sign up & login                     Sign up & login   Not yet     │
│ ○  Forms · Mobile layout · Usability   …                 Not yet     │
└──────────────────────────────────────────────────────────────────────┘
   You can leave this page. The report will be on your dashboard.
```
- `PageHeader`: eyebrow "Dashboard / {project} / Scan"; **sem título visível grande** (o título do bloco central faz esse papel); para leitores de tela, `h1 className="sr-only"` "Scan in progress". Ação: "Cancel scan" (2.4).
- **Bloco central:** `Card className="items-center text-center py-10 md:py-14"`.
  - `DinoMascot pose="scanning" className="w-40 md:w-48"` (o `animate-dino-bob` já vem da pose).
  - Frase do status (fundação 5.1), `mt-6 font-display text-2xl md:text-[28px] font-semibold tracking-[-0.02em]`. Fica dentro de `<p role="status" aria-live="polite">` para anunciar cada troca.
  - Linha: `UrlText` + "· Started {mm:ss}" com cronômetro local (`tabular-nums`), atualizado a cada 1 s a partir de `started_at` (ou de `created_at` em `queued`).
  - **Trilha de etapas** (`ol`, `mt-8`, `flex items-center gap-2`): 4 etapas, "Queued", "Checking URL", "Running", "Analyzing".
    - Concluída: ponto `size-2.5 rounded-full bg-primary` + texto `text-foreground`.
    - Atual: `Spinner size-4 text-primary` + texto `font-medium text-foreground`, `aria-current="step"`.
    - Futura: ponto `size-2.5 rounded-full border-2 border-border` + `text-muted-foreground`.
    - Entre etapas: linha `h-px flex-1 bg-border` (verde `bg-primary` se concluída).
  - **Sem barra de porcentagem na semana 1.** Com 1 check só, uma `Progress` seria fingimento. Quando houver vários checks (semana 2+), acrescente abaixo da trilha `Progress value={done/total*100} className="h-1.5 max-w-sm mx-auto"` e a frase vira "Dino is sniffing around your app… {done} of {total} checks done."
- **Lista de checks** (`Card` com `CardHeader` "Checks"): `ul` com `Item size="sm"` por check, vindo da mesma constante do painel de escopo (04 §3).
  - Ícone: `Spinner` (rodando), `circle-check` verde (terminou passed), `circle` `text-muted-foreground` (ainda não), `circle-minus` (não vai rodar).
  - Categoria `text-xs text-muted-foreground` (`hidden sm:block`).
  - Estado à direita: "Running", "Done", "Not yet available" para os checks fora da semana 1. Na semana 1, como só existe `navigation/initial_load`, os outros aparecem já como "Not available yet" em `text-muted-foreground`, transparentes desde o início.
- Abaixo: `p className="mt-4 text-center text-sm text-muted-foreground"`: "You can leave this page. The report will be on your dashboard."

### 2.2 Mobile
- Mascote `w-32`, frase `text-xl`.
- Trilha de etapas vira vertical (`flex-col items-start`, linha `w-px h-4 ml-1`), alinhada à esquerda dentro do card, `text-left`.
- "Cancel scan" vai para o rodapé fixo (mesmo padrão do 1.2), `variant="outline"`.
- Lista de checks sem coluna de categoria.

### 2.3 Polling
- Client component `ScanLiveStatus` com `GET /api/scans/{id}` a cada 3 s enquanto o status é ativo.
- Pare o polling quando a aba está oculta (`document.visibilityState`), retome ao voltar.
- Falha de rede no polling: mantenha a última tela, mostre abaixo da trilha `text-sm text-muted-foreground` com `wifi-off`: "Lost connection. Retrying…". Não troque para erro.
- Estado final: `router.refresh()` para o Server Component renderizar o relatório (06). Se terminou em `failed`/`cancelled`, renderiza o estado correspondente do 06.
- Sem `"use cache"` nessa leitura.

### 2.4 Cancelar
- Botão: `Button variant="outline" size="lg"` + `square` (ícone de parar): "Cancel scan".
- Abre `AlertDialog`:
  - Título: "Cancel this scan?"
  - Texto: "Dino will stop testing. Nothing on your site will be changed."
  - Ações: `AlertDialogCancel` "Keep scanning" e `AlertDialogAction` "Cancel scan" (`variant="destructive"` do botão: fundo avermelhado suave, nunca vermelho sólido).
- Depois de confirmar: o botão vira `disabled` com `Spinner` + "Cancelling…", e a frase central muda para "Stopping the scan…". O polling continua até `cancelled`.
- Erro `scan_not_cancellable`: `toast.info` (fundação 5.6) e segue o polling (o scan terminou sozinho).

### 2.5 Estado `cancelled` (final)
- Mesmo card central, mascote **removido** (sem pose), ícone `circle-slash` `size-10 text-muted-foreground` no lugar.
- Título: "Scan cancelled". Texto: "Nothing was changed on your site."
- Ações: `Button size="xl"` "Run scan again" + `Button variant="ghost" size="xl"` "Back to project".
- Se algum check chegou a terminar antes do cancelamento, a lista mostra o resultado dele; o resto, "Didn't run".

---

## 3. Aceite visual

- [ ] A frase central muda com o status e é anunciada pelo leitor de tela (`aria-live`).
- [ ] O Dino balança só sem `prefers-reduced-motion`.
- [ ] Na semana 1 não aparece barra de porcentagem; os checks futuros aparecem como "Not available yet" desde o início.
- [ ] Polling para quando a aba fica oculta e não vira tela de erro numa queda de rede.
- [ ] Cancelar pede confirmação, mostra "Cancelling…" e termina em "Scan cancelled" sem pose de bug.
- [ ] "Run scan" desabilitado com tooltip acessível por teclado quando há scan ativo.
- [ ] Em 375 px: histórico em lista, botões fixos no rodapé sem cobrir conteúdo.
