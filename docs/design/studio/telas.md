# Otto Studio · telas da demo (quadro, calendário, cartão, conexão com o Claude, landing)

> O verificador de sites ("scanner") saiu do código em 01/01/2027. As citações a ele, a `apps/web` e às specs antigas ficam como histórico.

**Status:** spec rápida da Marina (15/12/2026) para a demo local de amanhã. A prioridade é a velocidade. Na dúvida, siga o que já existe no app do scanner.
**Nomes do schema** (Júlia, `feat/creators-db`): rede = `platform`, etapa = `status` (`idea`, `script`, `recording`, `editing`, `published`), data = `scheduled_date`, origem = `source` (`web` | `mcp`).
**Base:** `marca-e-design-system.md` e `00-fundacao.md`. Use os mesmos tokens, fontes, `Button`, `Badge`, `Card`, `Sheet`, `Dialog`, `Tabs`, `ToggleGroup`, `PageHeader`, `EmptyState` e `OttoMascot`. A casca segue `03-dashboard.md §1`.
**Rotas** (sugestão; quem decide é o plano da Helena): `/[locale]` landing · `/board` · `/calendar` · `/connect` · cartão aberto com `?card=<id>` sobre a página atual.
**Ordem de corte** (do último para o primeiro, se faltar tempo): arrastar no calendário → contador da legenda → destaque "via Claude" → visão mensal no mobile.

---

## 0. Tokens novos

### 0.1 Etapas do cartão (`status`)
Cada etapa tem um ponto colorido e um badge suave. O verde fica só para "Publicado". O roxo continua reservado (no scanner, ele significa falha do Otto) e o vermelho continua só para erro de campo.

| Valor | en | pt-BR | es | Claro (bg / fg) | Escuro (bg / fg) | Ponto |
|---|---|---|---|---|---|---|
| `idea` | Idea | Ideia | Idea | `#FEF7E0` / `#8A5A00` | `#2A2410` / `#FFD873` | `#FFC94A` (sun) |
| `script` | Script | Roteiro | Guion | `#EFF6FF` / `#1D4ED8` | `#0F1B2E` / `#93C5FD` | `#3B82F6` |
| `recording` | Recording | Gravação | Grabación | `#FFF1EE` / `#B4372A` | `#2B1613` / `#FFB0A5` | `#FF8A7A` (blush) |
| `editing` | Editing | Edição | Edición | `#ECFEFF` / `#0E7490` | `#0C2328` / `#67E8F9` | `#06B6D4` |
| `published` | Published | Publicado | Publicado | `#EEFBF2` / `#1C7F41` | `#0F2416` / `#7EDF9F` | `#2FBF62` |

```css
/* :root */
--stage-idea: #FEF7E0; --stage-idea-fg: #8A5A00; --stage-idea-dot: #FFC94A;
--stage-script: #EFF6FF; --stage-script-fg: #1D4ED8; --stage-script-dot: #3B82F6;
--stage-recording: #FFF1EE; --stage-recording-fg: #B4372A; --stage-recording-dot: #FF8A7A;
--stage-editing: #ECFEFF; --stage-editing-fg: #0E7490; --stage-editing-dot: #06B6D4;
--stage-published: #EEFBF2; --stage-published-fg: #1C7F41; --stage-published-dot: #2FBF62;
/* .dark: troque só bg e fg pelos valores da tabela; os pontos ficam iguais */
```
Registre todos em `@theme inline` como `--color-stage-*`, igual aos `--sev-*`. Os mapas ficam num único arquivo, `lib/ui/studio-labels.ts`, com rótulo, ícone e classes (igual à fundação §5).

### 0.2 Redes (`platform`)
Use **nome em texto + ponto colorido**, sem logo oficial: é mais rápido e evita problema de marca. O ícone é do lucide e é genérico.

| Valor | Rótulo (igual nos 3 idiomas) | Ponto | Ícone lucide |
|---|---|---|---|
| `tiktok` | TikTok | `#00C2CB` | `music-2` |
| `youtube` | YouTube | `#FF4D4D` | `play` |
| `instagram` | Instagram | `#D6409F` | `camera` |
| `x` | X | `foreground` (preto no claro, branco no escuro) | `at-sign` |

`NetworkChip`: `inline-flex h-6 items-center gap-1.5 rounded-full border px-2 text-xs font-medium` + ponto `size-2 rounded-full`. Os pontos de rede e de etapa têm sempre um rótulo ao lado: a cor nunca é a única informação.

---

## 1. Casca do app

```
Desktop
┌───────────────────────────────────────────────────────────────────────────────┐
│ [◉ otto]   Quadro   Calendário   Conectar ao Claude      [+ Novo cartão] (AN)▾│ h-16
└───────────────────────────────────────────────────────────────────────────────┘
Mobile
┌─────────────────────────┐
│ [◉ otto]        [+] (AN)│ h-14
├─────────────────────────┤
│ conteúdo                │
├─────────────────────────┤
│ ▦ Quadro  ▤ Agenda  ⚡ Claude │ barra inferior h-16, fixa
└─────────────────────────┘
```
- O header é o mesmo do scanner (03-dashboard §1): `Wordmark`, links ghost com `aria-current="page"`, menu do usuário com e-mail, Tema, **Idioma** (o mesmo seletor EN/ES/PT do scanner) e Sair.
- Ícones lucide dos links: Quadro `square-kanban`, Calendário `calendar-days`, Conectar ao Claude `plug`.
- "Novo cartão" (`Button size="lg"`, ícone `plus`) abre o cartão vazio (§4).
- No mobile, a navegação vai para uma barra inferior (`fixed inset-x-0 bottom-0 border-t bg-background/90 backdrop-blur pb-[env(safe-area-inset-bottom)]`) com 3 itens: ícone em cima e texto `text-xs` embaixo. O `main` ganha `pb-24`.
- **O quadro e o calendário são largos:** o `main` dessas duas telas usa `max-w-none px-5 md:px-8`, e não os 1120px do scanner. Landing, Conectar e auth continuam com `max-w-[1120px]`.

### 1.1 Barra de ferramentas (quadro e calendário)
```
Quadro                                    (· ao vivo)
[Todas] [● TikTok] [● YouTube] [● Instagram] [● X]          [Quadro|Calendário]
```
- Título: `PageHeader` com H1 "Quadro" / "Calendário".
- **Filtro por rede:** `ToggleGroup type="multiple" variant="outline" size="sm"`, com um `NetworkChip` em cada item. "Todas" limpa a seleção (nada marcado = todas). O filtro fica na URL (`?net=tiktok,youtube`) e vale nas duas telas.
- **Indicador "ao vivo"**, à direita do título: ponto `size-2 bg-primary animate-pulse` + `text-xs text-muted-foreground` "Ao vivo". Ele mostra que os cartões do Claude aparecem sozinhos. Se a conexão em tempo real cair, troque por "Atualize para ver mudanças" e um botão `ghost size="sm"` "Atualizar" (ícone `refresh-cw`).
- **Cartão novo vindo do Claude:** quando chega um cartão que esta tela não criou, ele entra com `animate-in fade-in zoom-in-95 duration-300` e fica 3 s com `ring-2 ring-primary/60`. Quando chegam vários de uma vez, aparece um toast (sonner): "O Claude criou 7 cartões" ou, se não houver campo de origem, "7 cartões novos". Com `prefers-reduced-motion`, fica só o ring.
- **"via Claude"** (corte se faltar tempo): se o schema guardar a origem (`source = 'mcp'`), o cartão mostra um ícone `sparkles size-3.5 text-muted-foreground` com tooltip "Criado pelo Claude". O schema já tem `source` (`web` | `mcp`).

---

## 2. Quadro (`/board`)

```
Desktop (≥ lg): 5 colunas lado a lado, rolagem horizontal se faltar espaço
┌─ ● Ideia  4  [+]┐┌─ ● Roteiro  2 [+]┐┌─ ● Gravação 1 [+]┐┌─ ● Edição  0 [+]┐┌─ ● Publicado 3 [+]┐
│┌──────────────┐ ││┌──────────────┐ ││ ...              ││ ┌ ─ ─ ─ ─ ─ ─ ┐ ││ ...               │
││● TikTok  Ter 16│││● YouTube Qui 18│││                  ││   Arraste um     ││                   │
││3 erros que    │││Rotina de manhã │││                  ││ │ cartão para cá│ ││                   │
││todo iniciante…│││em 60 segundos  │││                  ││  ─ ─ ─ ─ ─ ─ ─  ││                   │
││"Você está     │││"Acordei às 5h…"│││                  ││                  ││                   │
││ errando…"  ✦  │││                │││                  ││                  ││                   │
│└──────────────┘ ││└──────────────┘ ││                  ││                  ││                   │
└─────────────────┘└─────────────────┘└──────────────────┘└──────────────────┘└───────────────────┘
```

### 2.1 Colunas
- Container: `flex gap-4 overflow-x-auto pb-4 snap-x` (no desktop, sem snap). Coluna: `w-72 shrink-0 flex flex-col rounded-2xl bg-muted/50 border` e altura `max-h-[calc(100svh-220px)]`. A lista de cartões rola dentro da coluna (`overflow-y-auto p-2 space-y-2`).
- Cabeçalho da coluna (`flex items-center gap-2 px-3 h-11`): ponto da etapa `size-2.5`, nome `text-sm font-semibold`, contagem `text-xs text-muted-foreground tabular-nums`, e `Button variant="ghost" size="icon-sm"` `plus` à direita (`aria-label="Novo cartão em Roteiro"`), que abre o cartão novo já com essa etapa.
- Ordem dos cartões na coluna: data crescente (sem data no fim) e, depois, criação. **Não** guarde ordem manual: soltar dentro da mesma coluna não muda nada. Isso economiza um campo e um bug.

### 2.2 Cartão no quadro (`BoardCard`)
- `Card` compacto: `rounded-xl border bg-card p-3 shadow-xs hover:border-foreground/20 cursor-grab active:cursor-grabbing`. O cartão inteiro é um botão que abre o cartão (§4), com `aria-label` = título.
- Linha 1 (`flex items-center justify-between`): `NetworkChip` e data `text-xs text-muted-foreground` com ícone `calendar` (formato curto do idioma: "Ter, 16 dez" / "Tue, Dec 16" / "mar, 16 dic"). Sem data: nada.
- Linha 2: título `text-sm font-semibold leading-snug line-clamp-2`.
- Linha 3 (opcional): o gancho entre aspas, `text-xs text-muted-foreground line-clamp-2 italic`. Se não houver gancho, não mostre.
- Canto inferior direito: `sparkles` se `source = mcp` (§1.1).
- Data passada e etapa ≠ Publicado: a data fica `text-[var(--stage-recording-fg)]` com o ícone `clock-alert`. É um aviso suave, não erro.

### 2.3 Arrastar e soltar
- Use `@dnd-kit/core` com sensores de ponteiro (distância de 6 px, para o clique continuar abrindo o cartão), de toque (delay de 200 ms) e de **teclado** (espaço pega e solta, setas mudam de coluna).
- Enquanto arrasta: o cartão original fica `opacity-40`, e o fantasma (`DragOverlay`) fica com `rotate-2 shadow-lg ring-2 ring-primary`. A coluna-alvo fica `bg-accent ring-2 ring-primary/40`.
- Ao soltar, mude o status de forma otimista. Se a API falhar, volte o cartão para a coluna original e mostre o toast "Não foi possível mover o cartão. Tente de novo."
- Coluna vazia: área tracejada `border-2 border-dashed rounded-xl h-24 grid place-items-center text-xs text-muted-foreground` com "Arraste um cartão para cá". Ela também é alvo de soltar.
- Anúncios para leitor de tela (`announcements` do dnd-kit): "Cartão {título} movido para {etapa}."

### 2.4 Mobile
- As colunas ficam `w-[85vw] snap-center`, com rolagem horizontal. Em cima, abaixo do filtro, há um `Tabs` rolável com as 5 etapas e as contagens, que pula para a coluna.
- Arrastar entre colunas no celular é ruim. Mantenha o toque longo, mas o caminho principal é abrir o cartão e trocar o **Status**.

### 2.5 Estados
- **Quadro vazio (nenhum cartão):** `EmptyState` centralizado, ocupando a área das colunas.
  - `OttoMascot pose="empty"` em 160 px.
  - Título: "Seu quadro está vazio".
  - Texto: "Peça ao Claude para planejar sua semana, ou crie o primeiro cartão você mesmo."
  - Ações: `Button` primário "Conectar ao Claude" → `/connect`, e `Button variant="outline"` "Novo cartão".
  - Abaixo, um exemplo de pedido em `code`, com botão de copiar: `Claude, monta minha semana de vídeos no Otto.`
- **Filtro sem resultado:** as colunas ficam, e cada uma mostra "Nada desta rede aqui". Acima, um link "Limpar filtro".
- **Carregando:** 5 colunas com 3 `Skeleton h-20 rounded-xl` cada.
- **Erro ao carregar:** `Alert` "Não foi possível carregar seus cartões." com botão "Tentar de novo".

---

## 3. Calendário (`/calendar`)

### 3.1 Barra própria (abaixo do filtro)
```
[‹] [Hoje] [›]   15 – 21 de dez. de 2026                  [Semana | Mês]
```
- `Button variant="outline" size="icon-sm"` para anterior e próximo (`chevron-left`/`chevron-right`, com aria "Semana anterior"/"Próxima semana" ou "Mês anterior"/"Próximo mês"), mais `Button variant="outline" size="sm"` "Hoje".
- Período: `text-lg font-semibold font-display`, formatado com `Intl.DateTimeFormat` do idioma (`formatRange`).
- `Tabs` "Semana" | "Mês". A visão e a data ficam na URL (`?view=week&d=2026-12-15`).
- **A semana começa na segunda** nos 3 idiomas (é mais simples e é o padrão de quem planeja conteúdo).
- Fuso: o do navegador. A data do cartão é `scheduled_date`, um dia sem hora. Isso evita bug de fuso na demo.

### 3.2 Semana
```
┌ Seg 15 ─────┬ Ter 16 ─────┬ Qua 17 ─────┬ Qui 18 ─────┬ Sex 19 ─────┬ Sáb 20 ─────┬ Dom 21 ─────┐
│ ●Tk 3 erros…│ ●Yt Rotina… │             │ ●Ig Bastid… │ ●Tk Trend…  │             │             │
│ ●X  Thread… │             │     [+]     │             │             │             │             │
└─────────────┴─────────────┴─────────────┴─────────────┴─────────────┴─────────────┴─────────────┘
 Sem data (3): [●Tk Ideia solta] [●Yt Collab com…] [●X Enquete…]
```
- Grade `grid grid-cols-7 gap-px rounded-2xl border bg-border overflow-hidden`, com cada dia `bg-card min-h-[420px] p-2 space-y-1.5`.
- Cabeçalho do dia: dia da semana curto `text-xs uppercase text-muted-foreground` e número `text-sm font-semibold tabular-nums`. **Hoje:** o número vira um círculo `size-7 rounded-full bg-primary text-primary-foreground`.
- **Mini-cartão (`CalendarChip`):** `w-full text-left rounded-lg border bg-background px-2 py-1.5 text-xs`.
  - Linha 1: ponto da rede e título `font-medium line-clamp-2`.
  - Linha 2: badge da etapa em `text-[10px]` com ponto e nome.
  - Clicar abre o cartão (§4).
- No hover de um dia vazio aparece um `+` ghost no centro, que cria um cartão com essa data.
- **Faixa "Sem data"**, abaixo da grade: `flex flex-wrap gap-2` com os chips dos cartões sem data. Se estiver vazia, não aparece.
- Arrastar um chip para outro dia muda a data, com o mesmo dnd-kit do quadro. Arrastar da faixa "Sem data" para um dia também funciona. **(primeiro corte se faltar tempo: nesse caso, a data muda só pelo cartão.)**

### 3.3 Mês
- Grade de 7 colunas por 5 ou 6 semanas, com cada célula `min-h-28 p-1.5`. Dias de fora do mês ficam `bg-muted/40 text-muted-foreground`.
- Até 3 `CalendarChip` compactos por dia (só a linha 1, `line-clamp-1`). O resto vira "+2 mais", um `Button variant="link" size="xs"` que abre um `Popover` com a lista do dia.
- Hoje: igual à semana.

### 3.4 Mobile
- **Semana vira agenda:** uma lista vertical por dia (`h3` "Segunda, 15 de dez."), com os `CalendarChip` em largura total. Dia sem cartão: "Nada planejado" `text-muted-foreground text-sm` + link "Adicionar".
- **Mês (corte se faltar tempo):** uma grade compacta só com pontos coloridos por rede, no máximo 3 por dia. Tocar num dia mostra a lista dele abaixo da grade.

### 3.5 Estados
- A semana vazia mostra a grade vazia e, acima dela, uma faixa `Alert` neutra com `OttoMascot pose="empty"` em 48 px: "Nada nesta semana. Peça ao Claude: “monta minha semana de vídeos no Otto”." (com botão de copiar o pedido).
- Carregando e erro: iguais ao quadro.

---

## 4. Cartão aberto (`CardSheet`)

Um único componente para criar e editar. Ele abre como `Sheet side="right"` com `sm:max-w-[560px]` no desktop e em tela cheia no mobile (`w-full`). Pode ser aberto pela URL `?card=<id>` (para o link funcionar e o Claude poder citar o cartão) e fecha com Esc.

```
┌──────────────────────────────────────────────┐
│ ● Roteiro ▾                    Salvo ✓   [✕] │
│                                              │
│ 3 erros que todo iniciante comete            │ ← título, text-2xl font-display
│                                              │
│ Rede      [● TikTok ▾]                       │
│ Status    [● Roteiro ▾]                      │
│ Data      [16/12/2026 📅]  [Limpar]          │
│ ─────────────────────────────────────────    │
│ Gancho                                       │
│ ┌──────────────────────────────────────────┐ │
│ │ Você está errando isso desde o 1º vídeo. │ │
│ └──────────────────────────────────────────┘ │
│ Roteiro                                      │
│ ┌──────────────────────────────────────────┐ │
│ │ (cresce com o texto, mín. 8 linhas)       │ │
│ └──────────────────────────────────────────┘ │
│ Legenda                          142 / 2.200 │
│ ┌──────────────────────────────────────────┐ │
│ └──────────────────────────────────────────┘ │
│ Notas                                        │
│ ┌──────────────────────────────────────────┐ │
│ └──────────────────────────────────────────┘ │
│ ─────────────────────────────────────────    │
│ ✦ Criado pelo Claude · atualizado há 2 min   │
│ [🗑 Excluir cartão]                           │
└──────────────────────────────────────────────┘
```

### 4.1 Topo
- `SheetHeader` fixo (`sticky top-0 bg-background border-b px-6 h-14 flex items-center gap-3`), com o badge da etapa atual à esquerda e o indicador de salvamento à direita: "Salvando…" (`Spinner size-3`), "Salvo" (`check`) ou "Não foi possível salvar" (`text-destructive`) + link "Tentar de novo".
- Título: um `textarea` sem borda e com altura automática, `text-2xl font-display font-semibold leading-tight resize-none bg-transparent focus-visible:outline-none`, com placeholder "Título do conteúdo". Ele é o `SheetTitle` acessível (use `aria-label` no campo e um `SheetTitle` sr-only com o mesmo texto).

### 4.2 Propriedades
- A grade é `grid grid-cols-[96px_1fr] items-center gap-x-4 gap-y-3 text-sm`, com o rótulo `text-muted-foreground`.
- **Rede:** `Select` com as 4 opções, cada uma com o `NetworkChip`.
- **Status:** `Select` com as 5 etapas, cada uma com ponto e nome.
- **Data:** `Input type="date"` nativo (rápido, acessível e já localizado pelo navegador), com `Button variant="ghost" size="sm"` "Limpar" ao lado quando houver data.

### 4.3 Textos
- Seções com rótulo `Label text-sm font-semibold` e `Textarea` (`field-sizing-content`, para crescer com o texto):

  | Campo | Mínimo | Placeholder pt-BR |
  |---|---|---|
  | Gancho | 2 linhas | "A primeira frase, que segura quem está rolando o feed." |
  | Roteiro | 8 linhas | "O que você vai falar ou mostrar, cena por cena." |
  | Legenda | 3 linhas | "O texto que vai junto com o post." |
  | Notas | 2 linhas | "Ideias, links, referências." |

- **Contador da legenda (corte se faltar tempo):** `text-xs text-muted-foreground tabular-nums` à direita do rótulo, mostrando o limite da rede. Os limites são TikTok 4.000, YouTube 5.000, Instagram 2.200 e X 280. Acima do limite, o contador fica `text-destructive` e aparece o texto "Passou do limite do {rede}." Isso **não** bloqueia o salvamento.
  - **Os limites precisam de conferência antes de ir para o ar.** As redes mudam esses números e não verifiquei os valores de hoje. Na demo, mostre o contador só como guia.
- Os textos podem ser longos e vir do Claude com quebras de linha. Preserve as quebras ao exibir em qualquer lugar (`whitespace-pre-wrap`) e **nunca** renderize como HTML.

### 4.4 Salvamento
- **Editar:** salva sozinho 800 ms depois da última digitação e ao sair do campo. As trocas de rede, status e data salvam na hora. Não há botão "Salvar".
- **Criar:** com o título vazio, o cartão ainda não existe. Ele é criado no primeiro salvamento com título. O rodapé mostra `Button` primário "Criar cartão", que é desabilitado sem título. Depois de criado, o fluxo vira o de editar.
  - Padrões ao criar: status = a coluna de onde veio (ou Ideia), data = o dia de onde veio (ou nenhuma), rede = a última usada (guardada em `localStorage`) ou TikTok.
- **O Claude mudou o cartão aberto:** se chegar uma atualização do mesmo cartão em tempo real enquanto ele está aberto, **não** sobrescreva o que a pessoa está digitando. Mostre um `Alert` no topo, "O Claude atualizou este cartão.", com o botão "Ver versão nova" (recarrega os campos). Se o campo não estiver em edição, atualize direto.

### 4.5 Rodapé
- Origem e data em `text-xs text-muted-foreground`: "Criado pelo Claude" ou "Criado por você", seguido de "· atualizado há 2 min" (`Intl.RelativeTimeFormat`).
- "Excluir cartão": `Button variant="ghost"` com `trash-2` e `text-destructive`. Ele abre um `AlertDialog` com:
  - título "Excluir este cartão?";
  - texto "Isso não pode ser desfeito.";
  - ações "Cancelar" e "Excluir" (`variant="destructive"`).

---

## 5. Conectar ao Claude (`/connect`)

O objetivo da tela é colocar o Claude escrevendo no quadro em 2 minutos. Ela é uma página de passos, com largura `max-w-[760px]`.

```
Conectar ao Claude
Seu Claude passa a criar e organizar cartões direto no seu quadro.

① Gere um token pessoal
   [+ Gerar token]
   ┌ Nome          Começa com      Criado      Último uso      ┐
   │ Mac de casa   otto_pat_4f2a…  15 dez.     há 3 min  ● ativo│ [Revogar]
   └───────────────────────────────────────────────────────────┘
② Instale no Claude
   [Claude Desktop | Claude Code]
   ┌ código ────────────────────────────────────────── [Copiar] ┐
③ Teste
   Abra o Claude e peça:
   [“Monta minha semana de vídeos no Otto: 5 TikToks sobre…”  ⧉]
   [“Move o vídeo de quarta para sexta.”                       ⧉]
   [“Quais cartões estão em roteiro?”                          ⧉]
```

### 5.1 Cabeçalho
`PageHeader` com o título "Conectar ao Claude" e a descrição "Seu Claude passa a criar e organizar cartões direto no seu quadro." À direita, um badge de status:
- "Conectado", com ponto verde (`--status-passed`), quando algum token foi usado nos últimos 10 min;
- "Ainda não conectado", neutro, quando não foi.

### 5.2 Passo 1: token
- Os passos são `ol` com um número em círculo `size-7 rounded-full bg-accent text-accent-foreground font-semibold` e o título `text-lg font-semibold`.
- "Gerar token" (`Button`, ícone `key-round`) abre um `Dialog` com o campo "Nome do token" (placeholder "Ex.: Mac de casa"; padrão "Claude") e o botão "Gerar".
- **Token criado:** o mesmo `Dialog` passa a mostrar:
  - o token em `InputGroup` `font-mono text-sm` só de leitura, com o botão "Copiar";
  - um `Alert` âmbar (`--stage-idea`) com ícone `triangle-alert`: "Copie agora. Por segurança, você não vai ver este token de novo.";
  - o botão "Pronto".
  - Ao fechar, o token some da memória do cliente. **Não** salve em `localStorage`, na URL ou em log.
- **Lista de tokens:** `Table` com Nome, Começa com (`font-mono`, só o prefixo público, por exemplo `otto_pat_4f2a…`), Criado, Último uso ("Nunca" ou relativo) e a ação "Revogar".
  - "Revogar" (`ghost`, `text-destructive`) abre um `AlertDialog` com o título "Revogar “{nome}”?", o texto "O Claude que usa este token perde o acesso na hora. Isso não pode ser desfeito." e o botão "Revogar".
  - Tokens revogados somem da lista (ou ficam `opacity-50` com o badge "Revogado", como a Helena preferir).
  - No mobile, a tabela vira uma lista de `Item`.
- **Sem tokens:** no lugar da tabela, o texto "Você ainda não tem tokens."
- **Nota de segurança** (`text-xs text-muted-foreground`, ícone `shield-check`): "O token dá acesso só aos seus cartões. Guardamos apenas uma versão cifrada dele. Se perder, revogue e gere outro." (Confirmar com a Helena se o hash é o que ela vai usar. "versão cifrada" é a forma simples de dizer hash.)

### 5.3 Passo 2: instalar
- `Tabs` "Claude Desktop" | "Claude Code". Cada aba tem um texto curto e um bloco de código com o botão "Copiar" (reaproveite o `CopyPromptBlock` com outro título).
- **O conteúdo exato vem do Caio** (comando, caminho do servidor e nome da variável). Abaixo está a forma da tela, com valores de exemplo:
  - **Claude Code:** "Rode no terminal:" + `claude mcp add otto --env OTTO_TOKEN=<seu token> -- <comando do Caio>`.
  - **Claude Desktop:** "Abra Configurações → Desenvolvedor → Editar configuração e cole dentro de `mcpServers`:" + o JSON. Depois: "Feche e abra o Claude Desktop de novo."
- **Token no bloco:** por padrão, o bloco mostra `<seu token>` destacado em `bg-[var(--stage-idea)]`. Se a pessoa acabou de gerar um token nesta visita, aparece o botão "Copiar com meu token", que monta o comando com o token ainda em memória, sem exibi-lo na tela.

### 5.4 Passo 3: testar
- Três pedidos de exemplo como `Button variant="outline"` em largura total e alinhados à esquerda, cada um com ícone `copy` e o toast "Copiado. Cole no Claude.":
  1. "Monta minha semana de vídeos no Otto: 5 TikToks e 2 YouTubes sobre {tema}, um por dia, começando na segunda."
  2. "Move o vídeo de quarta para sexta no Otto."
  3. "Quais cartões do Otto estão em roteiro?"
- Abaixo deles, um link "Abrir o quadro" → `/board`.

---

## 6. Landing (`/[locale]`)

Escura, como a do scanner. Reaproveite `components/marketing/*`: nav, seletor de idioma, `Section`, eyebrow, FAQ em accordion e rodapé. Troque só o conteúdo. **Sem lista de espera:** o CTA leva a "Criar conta" (`/signup`). Se o cadastro continuar fechado, a Helena decide o destino.

```
[◉ otto]          Como funciona   Dúvidas          EN▾  Entrar  [Criar conta]

                     ● Para criadores de conteúdo
              Sua IA planeja.
              O [◉]Otto organiza.
   Peça ao Claude para montar sua semana de vídeos. Os cartões aparecem
   no seu quadro e no seu calendário, prontos para gravar.
              [Começar →]   [Entrar]

  ┌────────── chat ──────────┐   →   ┌──────── quadro ─────────────────┐
  │ Você: Claude, monta minha │       │ Ideia   Roteiro  Gravação ...   │
  │ semana de vídeos no Otto. │       │ [card] [card]   [card]          │
  │ Claude: Criei 7 cartões ✓ │       │ (cartões entram um a um)        │
  └───────────────────────────┘       └─────────────────────────────────┘

  COMO FUNCIONA — Três passos. Nenhuma planilha.
  ① Conecte o Claude   ② Peça em português   ③ Grave, edite e publique

  UM LUGAR PARA TUDO — Do gancho à legenda.
  [quadro]  [calendário]  [cartão aberto]   (3 cards com mini-ilustração)

  DÚVIDAS (4)            CTA final com mascote            rodapé
```

### 6.1 Herói
- Chip: "● Para criadores de conteúdo".
- H1 (2 linhas): "Sua IA planeja." / "O {mark}Otto organiza.". Use o mesmo tile do `OttoMark` colado antes da palavra Otto, como no scanner (rich text `<otto>`).
- Subtítulo: "Peça ao Claude para montar sua semana de vídeos. Os cartões aparecem no seu quadro e no seu calendário, prontos para gravar."
- Botões: primário "Começar" (`arrow-right`, `shadow-glow`) → `/signup` e `outline` "Entrar" → `/login`.
- Linha de apoio `text-sm text-muted-foreground`: "Para TikTok, YouTube, Instagram e X." Os nomes ficam em texto, sem logos.

### 6.2 Demo animada (o "uau" da página)
- Dois painéis lado a lado (`lg:grid-cols-[2fr_3fr]`, empilhados no mobile), feitos com HTML e não com imagem, para o texto ser traduzido.
  - **Esquerda, um chat:** a bolha do usuário "Claude, monta minha semana de vídeos no Otto." (alinhada à direita, `bg-secondary`). Depois vem a resposta do Claude, "Pronto. Criei 7 cartões no seu quadro, de segunda a domingo.", com ícone `sparkles`. Não use a marca nem o logo do Claude: o nome fica só em texto.
  - **Direita, um mini quadro:** 3 colunas (Ideia, Roteiro, Gravação), com 7 `BoardCard` de exemplo que entram um a um (`fade-in slide-in-from-top-2`, 120 ms de intervalo), 400 ms depois de a resposta aparecer.
- A animação começa quando o painel entra na tela (`IntersectionObserver`) e roda uma vez só. Com `prefers-reduced-motion`, tudo aparece pronto.
- Badge "Exemplo" no canto, como no relatório de exemplo do scanner.
- Títulos de exemplo (pt):
  - "3 erros que todo iniciante comete" (TikTok)
  - "Minha rotina de manhã em 60 s" (TikTok)
  - "Testei o app mais falado da semana" (YouTube)
  - "Bastidores da gravação" (Instagram)
  - "Thread: o que aprendi em 100 vídeos" (X)
  - "Responder comentários da semana" (TikTok)
  - "Collab com outro criador" (YouTube)

### 6.3 Como funciona (3 passos, mesmo componente do scanner)
1. **Conecte o Claude:** "Gere um token no Otto e cole um comando no Claude. Leva dois minutos."
2. **Peça como você já pede:** "“Monta minha semana”, “move o vídeo de quarta para sexta”. O Claude escreve direto no seu quadro."
3. **Grave e publique:** "Arraste cada cartão de ideia até publicado e veja tudo no calendário."

### 6.4 Um lugar para tudo (3 cards)
- **Quadro:** "Ideia, roteiro, gravação, edição e publicado. Arraste e pronto."
- **Calendário:** "Sua semana e seu mês de posts, por rede."
- **Cartão completo:** "Gancho, roteiro, legenda e notas no mesmo lugar."

### 6.5 Dúvidas (4)
1. **"Que IA funciona com o Otto?"** "Por enquanto, o Claude (no Claude Desktop e no Claude Code), no seu computador."
2. **"O Otto publica nas minhas redes?"** "Não. O Otto organiza o que você vai criar. A publicação continua com você."
3. **"O Claude vê os cartões de outras pessoas?"** "Não. O token dá acesso só aos seus cartões, e você pode revogá-lo quando quiser."
4. **"Preciso saber programar?"** "Não. Você só precisa copiar e colar um comando. A página Conectar ao Claude mostra o passo a passo."
- **Não prometa:** ChatGPT, Gemini, publicação automática, preço ou "grátis". Nada disso está no escopo.

### 6.6 CTA final e rodapé
- CTA: `OttoMascot pose="hero"` + H2 "Sua próxima semana de vídeos, planejada em um pedido." + botão "Começar".
- Rodapé: igual ao do scanner, com o tagline "Rotina de criação, organizada pela sua IA." e o seletor de idioma.

### 6.7 Metadados
- title: "Otto · Sua IA planeja, o Otto organiza".
- description: o subtítulo do herói.
- OG: reaproveite a OG atual do scanner na demo. **Não é prioridade para amanhã.** Faço a nova depois.

---

## 7. Textos nos 3 idiomas (chaves principais)

Siga o tom do scanner ([textos/i18n/glossario-e-tom.md](../textos/i18n/glossario-e-tom.md)): "você" no pt, "tú" no es, "Otto" sem artigo no es e com artigo no pt, e botões no infinitivo no pt.

| Chave | en | pt-BR | es |
|---|---|---|---|
| nav.board | Board | Quadro | Tablero |
| nav.calendar | Calendar | Calendário | Calendario |
| nav.connect | Connect Claude | Conectar ao Claude | Conectar Claude |
| nav.connectShort (barra mobile) | Claude | Claude | Claude |
| nav.agenda (barra mobile) | Agenda | Agenda | Agenda |
| card.new | New card | Novo cartão | Nueva tarjeta |
| card.create | Create card | Criar cartão | Crear tarjeta |
| card.titlePlaceholder | Content title | Título do conteúdo | Título del contenido |
| card.network | Network | Rede | Red |
| card.status | Status | Status | Estado |
| card.date | Date | Data | Fecha |
| card.clearDate | Clear | Limpar | Quitar |
| card.hook | Hook | Gancho | Gancho |
| card.script | Script | Roteiro | Guion |
| card.caption | Caption | Legenda | Descripción |
| card.notes | Notes | Notas | Notas |
| card.hookPh | The first line that stops the scroll. | A primeira frase, que segura quem está rolando o feed. | La primera frase, la que detiene el scroll. |
| card.scriptPh | What you'll say or show, scene by scene. | O que você vai falar ou mostrar, cena por cena. | Lo que vas a decir o mostrar, escena por escena. |
| card.captionPh | The text that goes with the post. | O texto que vai junto com o post. | El texto que acompaña la publicación. |
| card.notesPh | Ideas, links, references. | Ideias, links, referências. | Ideas, enlaces, referencias. |
| card.overLimit | Over the {network} limit. | Passou do limite do {network}. | Supera el límite de {network}. |
| card.saving | Saving… | Salvando… | Guardando… |
| card.saved | Saved | Salvo | Guardado |
| card.saveError | Couldn't save | Não foi possível salvar | No se pudo guardar |
| card.byClaude | Created by Claude | Criado pelo Claude | Creada por Claude |
| card.byYou | Created by you | Criado por você | Creada por ti |
| card.claudeUpdated | Claude updated this card. | O Claude atualizou este cartão. | Claude actualizó esta tarjeta. |
| card.showNew | Show new version | Ver versão nova | Ver versión nueva |
| card.delete | Delete card | Excluir cartão | Eliminar tarjeta |
| card.deleteTitle | Delete this card? | Excluir este cartão? | ¿Eliminar esta tarjeta? |
| card.deleteText | This can't be undone. | Isso não pode ser desfeito. | Esto no se puede deshacer. |
| card.moveError | Couldn't move the card. Try again. | Não foi possível mover o cartão. Tente de novo. | No se pudo mover la tarjeta. Inténtalo de nuevo. |
| board.dropHere | Drag a card here | Arraste um cartão para cá | Arrastra una tarjeta aquí |
| board.addIn | New card in {status} | Novo cartão em {status} | Nueva tarjeta en {status} |
| board.emptyTitle | Your board is empty | Seu quadro está vazio | Tu tablero está vacío |
| board.emptyText | Ask Claude to plan your week, or create the first card yourself. | Peça ao Claude para planejar sua semana, ou crie o primeiro cartão você mesmo. | Pide a Claude que planifique tu semana, o crea la primera tarjeta tú mismo. |
| board.examplePrompt | Claude, plan my week of videos in Otto. | Claude, monta minha semana de vídeos no Otto. | Claude, arma mi semana de videos en Otto. |
| board.noMatch | Nothing from this network here | Nada desta rede aqui | Nada de esta red aquí |
| board.clearFilter | Clear filter | Limpar filtro | Quitar filtro |
| board.loadError | Couldn't load your cards. | Não foi possível carregar seus cartões. | No se pudieron cargar tus tarjetas. |
| board.moved (sr) | Card {title} moved to {status}. | Cartão {title} movido para {status}. | Tarjeta {title} movida a {status}. |
| filter.all | All | Todas | Todas |
| live.on | Live | Ao vivo | En vivo |
| live.off | Refresh to see changes | Atualize para ver mudanças | Actualiza para ver los cambios |
| live.refresh | Refresh | Atualizar | Actualizar |
| live.toastClaude | {count, plural, one {Claude created # card} other {Claude created # cards}} | {count, plural, one {O Claude criou # cartão} other {O Claude criou # cartões}} | {count, plural, one {Claude creó # tarjeta} other {Claude creó # tarjetas}} |
| live.toastNew | {count, plural, one {# new card} other {# new cards}} | {count, plural, one {# cartão novo} other {# cartões novos}} | {count, plural, one {# tarjeta nueva} other {# tarjetas nuevas}} |
| cal.today | Today | Hoje | Hoy |
| cal.week | Week | Semana | Semana |
| cal.month | Month | Mês | Mes |
| cal.noDate | No date | Sem data | Sin fecha |
| cal.more | +{count} more | +{count} mais | +{count} más |
| cal.nothing | Nothing planned | Nada planejado | Nada planificado |
| cal.add | Add | Adicionar | Agregar |
| cal.emptyWeek | Nothing this week. Ask Claude: “plan my week of videos in Otto”. | Nada nesta semana. Peça ao Claude: “monta minha semana de vídeos no Otto”. | Nada esta semana. Pídele a Claude: “arma mi semana de videos en Otto”. |
| connect.title | Connect Claude | Conectar ao Claude | Conectar Claude |
| connect.lead | Claude creates and organizes cards right on your board. | Seu Claude passa a criar e organizar cartões direto no seu quadro. | Claude crea y organiza tarjetas directamente en tu tablero. |
| connect.connected | Connected | Conectado | Conectado |
| connect.notConnected | Not connected yet | Ainda não conectado | Aún no conectado |
| connect.step1 | Create a personal token | Gere um token pessoal | Genera un token personal |
| connect.generate | Create token | Gerar token | Generar token |
| connect.tokenName | Token name | Nome do token | Nombre del token |
| connect.tokenNamePh | E.g. Home Mac | Ex.: Mac de casa | Ej.: Mac de casa |
| connect.copyNow | Copy it now. For safety, you won't see this token again. | Copie agora. Por segurança, você não vai ver este token de novo. | Cópialo ahora. Por seguridad, no volverás a ver este token. |
| connect.done | Done | Pronto | Listo |
| connect.colName / colPrefix / colCreated / colLastUsed | Name · Starts with · Created · Last used | Nome · Começa com · Criado · Último uso | Nombre · Empieza por · Creado · Último uso |
| connect.never | Never | Nunca | Nunca |
| connect.revoke | Revoke | Revogar | Revocar |
| connect.revokeTitle | Revoke “{name}”? | Revogar “{name}”? | ¿Revocar “{name}”? |
| connect.revokeText | Claude loses access with this token right away. This can't be undone. | O Claude que usa este token perde o acesso na hora. Isso não pode ser desfeito. | Claude pierde el acceso con este token al instante. Esto no se puede deshacer. |
| connect.none | You don't have any tokens yet. | Você ainda não tem tokens. | Aún no tienes tokens. |
| connect.safety | The token only gives access to your cards. We only keep an encrypted version of it. If you lose it, revoke it and create another. | O token dá acesso só aos seus cartões. Guardamos apenas uma versão cifrada dele. Se perder, revogue e gere outro. | El token solo da acceso a tus tarjetas. Solo guardamos una versión cifrada. Si lo pierdes, revócalo y genera otro. |
| connect.step2 | Install it in Claude | Instale no Claude | Instálalo en Claude |
| connect.copyWithToken | Copy with my token | Copiar com meu token | Copiar con mi token |
| connect.step3 | Try it | Teste | Pruébalo |
| connect.tryLead | Open Claude and ask: | Abra o Claude e peça: | Abre Claude y pide: |
| connect.copiedToast | Copied. Paste it into Claude. | Copiado. Cole no Claude. | Copiado. Pégalo en Claude. |
| connect.openBoard | Open the board | Abrir o quadro | Abrir el tablero |
| landing.chip | For content creators | Para criadores de conteúdo | Para creadores de contenido |
| landing.title1 | Your AI plans. | Sua IA planeja. | Tu IA planifica. |
| landing.title2 | <otto>Otto</otto> organizes. | O <otto>Otto</otto> organiza. | <otto>Otto</otto> lo organiza. |
| landing.subtitle | Ask Claude to plan your week of videos. The cards show up on your board and calendar, ready to film. | Peça ao Claude para montar sua semana de vídeos. Os cartões aparecem no seu quadro e no seu calendário, prontos para gravar. | Pídele a Claude que arme tu semana de videos. Las tarjetas aparecen en tu tablero y en tu calendario, listas para grabar. |
| landing.start | Get started | Começar | Empezar |
| landing.networks | For TikTok, YouTube, Instagram and X. | Para TikTok, YouTube, Instagram e X. | Para TikTok, YouTube, Instagram y X. |
| landing.demoUser | Claude, plan my week of videos in Otto. | Claude, monta minha semana de vídeos no Otto. | Claude, arma mi semana de videos en Otto. |
| landing.demoClaude | Done. I created 7 cards on your board, Monday to Sunday. | Pronto. Criei 7 cartões no seu quadro, de segunda a domingo. | Listo. Creé 7 tarjetas en tu tablero, de lunes a domingo. |
| landing.howTitle | Three steps. No spreadsheet. | Três passos. Nenhuma planilha. | Tres pasos. Sin hojas de cálculo. |
| landing.footerTagline | Your creative routine, organized by your AI. | Rotina de criação, organizada pela sua IA. | Tu rutina de creación, organizada por tu IA. |

Os textos longos da landing (passos, cards e dúvidas) estão em pt-BR nas §6.3 a §6.5. O Pedro pode traduzir en/es com este tom, e eu reviso no fim. Status e redes estão na §0.

---

## 8. Aceite visual (o que eu vou conferir na demo)
1. Claro e escuro sem contraste quebrado. Cada etapa tem cor própria e legível, e o verde aparece só em Publicado e nos botões.
2. O Claude cria a semana e os cartões entram animados no quadro e no calendário, sem recarregar (ou com o botão "Atualizar").
3. Arrastar no quadro funciona com mouse e com teclado, e o clique ainda abre o cartão.
4. O cartão salva sozinho e mostra "Salvo". Textos longos do Claude mantêm as quebras de linha.
5. O token aparece uma vez só e não volta depois de fechar o diálogo.
6. Os 3 idiomas cabem: "Grabación" e "Publicado" nos cabeçalhos das colunas de 288 px, e "Conectar ao Claude" no header (no `md`, se não couber, só o ícone + tooltip).
7. 375 px sem rolagem horizontal da página (só a do quadro, que é intencional).
