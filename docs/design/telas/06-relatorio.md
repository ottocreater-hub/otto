# 06 · Relatório

**Rota:** `/scans/[scanId]` quando o status é final (`completed`, `failed`, `cancelled`). `cancelled` está em [05 §2.5](05-projeto-e-execucao.md).
**Pré-requisito:** [00-fundacao.md](00-fundacao.md) (mapas 5.1 a 5.7, `CopyPromptBlock`, `UrlText`).
**Princípios (spec §5 e §9):** evidência antes de explicação; "o app falhou" ≠ "o Dino não conseguiu testar"; mostrar sempre o que **não** foi testado; nunca "production ready"; texto de evidência sempre como texto puro.

O relatório tem duas versões:
- **Semana 1** (seção 3): só `test_cases` (um check, "Page loads"), sem `findings`.
- **Completa** (seção 4): com `findings` (semana 2 em diante).

As duas compartilham o cabeçalho (1), o resumo (2) e o "not tested" (5).

---

## 1. Cabeçalho do relatório

### Desktop
```
Dashboard / my-saas / Report
┌──────────────────────────────────────────────────────────────────────┐
│ [Dino found-bug, w-28]  Found 5 things worth a look. 1 critical.     │
│                         https://my-saas.lovable.app ↗                │
│                         Dec 14, 14:02 · took 48s · Desktop           │
│                                            [↻ Run again] [⋯]         │
└──────────────────────────────────────────────────────────────────────┘
```
- `PageHeader`: eyebrow "Dashboard / {project} / Report". O título visível é a frase-resumo, dentro de um card de destaque:
- `Card className="flex-row items-center gap-5 p-5 md:p-6"`:
  - `DinoMascot` (pose pela tabela 1.1), `w-20 md:w-28 shrink-0`.
  - `h1 className="font-display text-2xl md:text-[28px] leading-tight font-semibold tracking-[-0.02em]"` = frase da tabela 1.1.
  - `UrlText` do `final_url` (ou `base_url`) com link externo.
  - Metadados `text-sm text-muted-foreground`, separados por `·`: data e hora de início, "took {duration}", viewports ("Desktop"; depois "Desktop, Tablet, Mobile").
  - Ações (`ml-auto`, no mobile vão para baixo, `w-full`): "Run again" (`Button variant="outline" size="lg"` + `rotate-cw`, regras do 05 §1.3) e `DropdownMenu` `ellipsis` com "Copy report link" e "Back to project".

### 1.1 Frase e pose por resultado

| Resultado | Pose | Frase (h1) | Fundo do card |
|---|---|---|---|
| `completed` com achados | `found-bug` | "Found {n} things worth a look." + " {c} critical." se houver críticos | `bg-card` |
| `completed` sem achados | `no-issues` | "Nothing broke in the checks we ran." | `bg-card` |
| `completed`, semana 1, check `passed` | `no-issues` | "Your page loaded fine." | `bg-card` |
| `completed`, semana 1, check `failed` | `found-bug` | "Your page returned an error." | `bg-card` |
| `completed`, check `inconclusive` | `couldnt-test` | "Dino couldn't check your page." | `bg-status-inconclusive` + `border-status-inconclusive-fg/20` |
| `failed` | `couldnt-test` | "Dino couldn't test your app." | `bg-status-inconclusive` + `border-status-inconclusive-fg/20` |

Singular: "Found 1 thing worth a look."

---

## 2. Resumo (`completed`)

Logo abaixo do cabeçalho, `mt-6 grid gap-3 grid-cols-2 md:grid-cols-4 lg:grid-cols-6`.

### Com achados (completa)
5 cards de severidade + 1 de checks:
- Card de severidade: `rounded-xl border bg-card p-4`, `SeverityBadge` em cima, número `mt-3 font-display text-3xl tabular-nums`. Zero fica `text-muted-foreground`. **É um botão de filtro:** `button` com `aria-pressed`; ativo ganha `ring-2 ring-ring`.
- Card "Checks": "{run} run · {skipped} not run" (`text-sm`), número grande = `checks_run`.

### Semana 1
3 cards: "Status" (`TestStatusBadge` + código HTTP `font-mono text-3xl`), "Load time" (`timing_ms.load` em s, `text-3xl tabular-nums`), "Console errors" (contagem; `text-sev-high-fg` se > 0).

### Aviso fixo (sempre, abaixo do resumo)
`p className="mt-4 flex gap-2 text-sm text-muted-foreground"` com `info size-4`: "This report only covers the checks Dino ran. It's not a guarantee your app is bug-free. See what wasn't tested below." O "below" é link para `#not-tested`.

---

## 3. Versão semana 1: o check "Page loads"

```
Page loads                                              [Passed]  Navigation
What we checked: whether https://my-saas.lovable.app opens in a real browser.

┌ Screenshot (Desktop) ─────────────┐  ┌ Details ─────────────────────────┐
│                                   │  │ Final URL   https://my-saas…/home │
│      [imagem, aspect 16:10]       │  │ HTTP status 200                   │
│                                   │  │ Redirects   2  ▾                  │
│  Password, email & card masked.   │  │ Page title  My SaaS — Home        │
└───────────────────────────────────┘  │ Load time   1.2 s (DOM 0.8 s)     │
                                       └───────────────────────────────────┘
[ Console (2) ] [ Network (1) ]   ← Tabs
┌──────────────────────────────────────────────────────────────────────┐
│ error  Uncaught TypeError: Cannot read properties of undefined…      │
│ warn   Deprecated API used…                                          │
└──────────────────────────────────────────────────────────────────────┘
```
- Seção `mt-10`: `h2 className="font-display text-2xl font-semibold"` "Page loads" + `TestStatusBadge` + categoria (`text-sm text-muted-foreground`, ícone `compass`).
- "What we checked": `text-[15px] text-muted-foreground` (texto vem do `expected`/`observed` do test_case; se não houver, use o texto acima).
- **Linha "What happened"** (só quando não é `passed`): `Alert` com o `observed` do test_case.
  - `failed`: `Alert` com `className="border-sev-critical-fg/20 bg-sev-critical text-sev-critical-fg"`, ícone `circle-x`, título "Your page responded with an error ({http_status})".
  - `inconclusive`: `className="border-status-inconclusive-fg/20 bg-status-inconclusive text-status-inconclusive-fg"`, ícone `unplug`, título "Dino couldn't check this page", texto = `observed` (DNS, TLS, timeout). Com `blocked_by_policy`: "Your site redirected Dino to an address it isn't allowed to visit (like a private network), so we stopped for safety." Linha final: "This isn't necessarily a bug in your app."
- **Grade evidência:** `mt-6 grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]`.
  - **Screenshot** (`EvidenceScreenshot`): `Card className="p-0 overflow-hidden"`. Header `h-10 px-4 border-b text-sm font-medium` "Screenshot" + `Badge variant="outline"` "Desktop". Imagem via `GET /api/artifacts/{id}/url` (URL assinada de 300 s): `img` (não `next/image`, URL externa curta) `className="w-full aspect-[16/10] object-cover object-top bg-muted"`, `alt="Screenshot of {final_url} on desktop"`. Clique abre `Dialog` em tela cheia (`max-w-[min(1200px,95vw)]`, imagem `object-contain`). Rodapé `px-4 py-2 text-xs text-muted-foreground`: "Password, email and card fields are masked."
    - Carregando: `Skeleton aspect-[16/10]`.
    - URL expirou (403 ao carregar): peça outra URL **uma vez** automaticamente; se falhar, placeholder `bg-muted` com `image-off` e "Couldn't load the screenshot." + `Button variant="ghost" size="sm"` "Retry".
    - Sem screenshot (artefato ausente, ou >30 dias): placeholder com "No screenshot for this check." / "Screenshots are deleted after 30 days."
  - **Detalhes** (`Card`, `CardTitle` "Details"): `dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm"`, `dt text-muted-foreground`, `dd` com:
    - "Final URL": `UrlText`.
    - "HTTP status": `font-mono` + cor: 2xx `text-status-passed-fg`, 3xx `text-foreground`, 4xx/5xx `text-sev-critical-fg`.
    - "Redirects": número; se > 0, `Collapsible` "Show" que lista `redirect_chain` como `ol` mono numerada (`status → url`).
    - "Page title": texto puro, `line-clamp-2`; vazio: "—".
    - "Load time": `timing_ms.load` em segundos com 1 casa; entre parênteses "DOM {domcontentloaded}".
- **Console e rede:** `Tabs` (`mt-6`), `TabsList` com "Console ({n})", "Page errors ({n})", "Network ({n})". Abas com 0 ficam visíveis, com o conteúdo (sem emoji): "No console errors or warnings." / "No uncaught errors." / "No failed requests or error responses."
  - Conteúdo: `Card className="p-0"` com `ScrollArea className="max-h-80"`, cada linha `flex gap-3 px-4 py-2.5 border-b last:border-0 font-mono text-[13px] leading-5`:
    - Console: nível (`error` em `text-sev-critical-fg`, `warning` em `text-sev-medium-fg`, `w-14 shrink-0`) + texto `whitespace-pre-wrap break-words`.
    - Network: método + status (cor como HTTP) ou motivo da falha + URL (`break-all`). Itens com `blocked_by_policy` ganham `Badge variant="inconclusive"` "Blocked for safety" (não é bug do app).
  - Os campos exatos de cada linha vêm do `collect.ts` do worker (Caio). Se um campo faltar, mostre "—", nunca invente.
  - Limites do coletor (50 console, 20 page errors, 50 requests): se a lista bater o limite, última linha `text-muted-foreground`: "Showing the first {n}. There may be more."

### Mobile
- Grade em 1 coluna: screenshot, depois detalhes.
- `TabsList` com rolagem horizontal (`w-full justify-start overflow-x-auto`), só a lista rola, nunca a página.
- Linhas de console quebram; nível acima do texto.

---

## 4. Versão completa: achados (semana 2+)

### 4.1 Barra de filtros
```
[All severities ▾]  [All categories ▾]  [Hide ignored ☐]          5 of 5 issues
```
- `div className="mt-10 flex flex-wrap items-center gap-2"`. `h2` antes: "Issues" (`font-display text-2xl`).
- Severidade: os cards do resumo (2) já filtram; aqui um `Select` espelhado ("All severities", "Critical"…), útil no mobile.
- Categoria: `Select` com as 6 categorias (fundação 5.4) + "All categories".
- `ToggleGroup type="single" variant="outline" size="sm"`: "Open" (`new`+`unconfirmed`), "Resolved", "Ignored". Padrão "Open".
- Contador `ml-auto text-sm text-muted-foreground`: "{shown} of {total} issues".
- Filtros vão para a URL (`?severity=high&category=form`), para o link do relatório abrir igual.
- Filtro sem resultado: `Empty` pequeno (sem mascote): "No issues match these filters." + `Button variant="link"` "Clear filters".

### 4.2 Lista de achados (`FindingList`)
`Accordion type="multiple"` (ordem: severidade, depois `confidence desc`). O primeiro achado `critical`/`high` abre por padrão.

**Linha fechada** (`AccordionTrigger className="py-4 hover:no-underline"`):
```
[Critical]  Sign up button returns a 500 error           /signup   [Observed]  ▾
            Forms · High confidence
```
- `SeverityBadge` + título `text-[15px] font-medium text-left` + caminho `font-mono text-xs text-muted-foreground` (`hidden sm:inline`) + badge de origem (fundação 5.5: `Badge variant="outline"` "Observed" com `eye`, ou "AI suggestion" com `sparkles` e `Tooltip`).
- Segunda linha `text-xs text-muted-foreground`: categoria · confiança (texto). Status `resolved`/`ignored`/`unconfirmed` vira badge aqui.

**Aberto** (`AccordionContent className="pb-6"`), nesta ordem (evidência primeiro):
1. **Evidência:** grade igual à da seção 3 (screenshot do passo + bloco técnico relevante: a linha de console ou a request que provou o achado, em mono).
2. **"What happened"** (`dl` em 2 colunas no desktop): "Expected" / "Observed", texto puro.
3. **"Steps to reproduce"**: `ol className="list-decimal pl-5 space-y-1.5 text-[15px]"`.
4. **"Where"**: página (`UrlText`) e viewport.
5. **"Suggestion"**: recomendação. Se `source = ai`, prefixo `Badge variant="outline"` "AI suggestion" e o texto do tooltip visível abaixo em `text-xs text-muted-foreground`.
6. **`CopyPromptBlock`** com o prompt do achado.
7. **Ações** (`flex gap-2 mt-4`): "Mark as resolved" (`variant="outline" size="sm"`, `check`), "Ignore" (`variant="ghost" size="sm"`, `eye-off`). Trocar status mostra `toast` com "Undo".

Subtítulos dentro do achado: `text-xs font-medium uppercase tracking-wider text-muted-foreground mb-2`.

Mobile: o caminho vai para a 2ª linha; ações em `w-full`.

### 4.3 Achado com confiança baixa ou `unconfirmed`
- Fica num grupo separado no fim da lista, `h3` "Possible issues" + `p text-sm text-muted-foreground`: "Dino isn't sure about these. Check them yourself before fixing anything." Nunca misture com bugs confirmados.

---

## 5. "What Dino didn't test" (`#not-tested`, sempre presente em `completed`)

```
What Dino didn't test
┌──────────────────────────────────────────────────────────────────────┐
│ ⊖ Links to other pages        Not available yet                      │
│ ⊖ Sign up & login              Needs a test account                  │
│ ⊖ Mobile layout                Not available yet                     │
└──────────────────────────────────────────────────────────────────────┘
Dino only tested what's listed above as run. A clean report isn't a guarantee.
```
- `section id="not-tested" className="mt-12"`, `h2` "What Dino didn't test" (`font-display text-2xl`).
- `Card className="py-0"` com `Item size="sm"` por item de `summary.checks_skipped`: ícone `circle-minus` `text-muted-foreground`, nome do check (fundação 5.4), motivo à direita `text-sm text-muted-foreground` (texto do `reason`, ex.: "Not available yet").
- Lista vazia: "Dino ran every check it has." (ainda com a frase final abaixo).
- Frase final `mt-3 text-sm text-muted-foreground`: "A clean report only means Dino found no problems in the checks it ran."

---

## 6. Scan `failed` (o Dino não conseguiu testar)

**Sempre roxo. Nunca vermelho, nunca pose de bug, nunca contagem de achados.**

```
┌──────────────────────────────────────────────────────────────────────┐  bg-status-inconclusive
│              [ Dino couldnt-test, w-40 ]                             │
│              Dino couldn't test your app                             │  text-status-inconclusive-fg
│   This is on our side, not a bug in your app.   ← apoio (fund. 5.7)  │
│   Dino's test stopped unexpectedly before…        ← motivo (5.7)     │
│   Nothing on your site was changed.                                  │
│                 [↻ Try again]   [Back to project]                    │
└──────────────────────────────────────────────────────────────────────┘
```
- Substitui o cabeçalho (1) e o resumo; não mostra 2, 3, 4 nem 5.
- `Card className="items-center text-center py-12 border-status-inconclusive-fg/20 bg-status-inconclusive"`.
- `DinoMascot pose="couldnt-test" className="w-36 md:w-40"`.
- `h1 className="mt-6 font-display text-2xl md:text-[28px] font-semibold text-status-inconclusive-fg"`: "Dino couldn't test your app".
- `p className="mt-2 text-[15px] text-foreground"`: frase de apoio **por código** (fundação 5.7). "This is on our side, not a bug in your app." vale só para `timeout`, `worker_lost`, `internal_error` e nulo.
- Motivo por `error_code` (fundação 5.7), `text-sm text-muted-foreground`. Não mostre `error_message` bruto ao usuário.
- "Nothing on your site was changed." (`text-sm text-muted-foreground`).
- Ações: "Try again" (`Button size="xl"` + `rotate-cw`, mesmas regras do "Run scan") e "Back to project" (`variant="ghost" size="xl"`). Em `target_blocked` e `invalid_target`, só "Back to project", como ação principal (`Button size="xl"`).
- Rodapé `mt-6 text-xs text-muted-foreground`: "Scan ID: {id}" em mono, com botão de copiar (`icon-xs`), para suporte.

---

## 7. Carregando e erro da página

- Carregando: cabeçalho com `Skeleton` circular `size-24` no lugar do mascote, `Skeleton h-8 w-80`, `h-4 w-56`; resumo com 4 `Skeleton h-24 rounded-xl`; bloco `Skeleton aspect-[16/10]`.
- Erro de carga (rede/servidor): igual ao dashboard (03 §2.6), título "We couldn't load this report".
- Não encontrado: `not-found` do grupo `(app)` (05 §1.6).

---

## 8. Aceite visual

- [ ] `failed` aparece em roxo, com a pose `couldnt-test` e sem nenhum vermelho; check `inconclusive` também.
- [ ] Check `failed` (app respondeu 4xx/5xx) aparece em vermelho com a pose `found-bug`.
- [ ] O aviso "not a guarantee" e a seção "What Dino didn't test" aparecem em todo `completed`.
- [ ] Screenshot carrega pela URL assinada; ao expirar, tenta de novo uma vez.
- [ ] Console e rede são texto puro (testar com `<script>` numa mensagem de console: deve aparecer escrito).
- [ ] "AI suggestion" é visualmente diferente de "Observed".
- [ ] Em 375 px: tudo em 1 coluna, abas rolam sozinhas, sem rolagem horizontal da página.
- [ ] Teclado: cards de severidade, abas, acordeão e "Copy prompt" alcançáveis e com foco visível.
