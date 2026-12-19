# Dino Studio · ajuste visual "calmo, tipo caderno"

**Status:** spec da Marina (16/12/2026). Ela vira tarefa do Pedro **depois** que o dono vir a demo atual, numa branch própria a partir da main e com review da Helena. **Não mexa na demo de agora.**
**Pedido do dono:** "se inspire um pouco no visual do Notion".
**O que pegamos é a sensação, não a cara.** Ficamos com:
- fundo claro e limpo;
- muito espaço em branco;
- tipografia calma e cinzas suaves;
- navegação numa barra lateral;
- um ícone em cada cartão;
- o cartão aberto como uma página de blocos;
- o quadro e o calendário como visões da mesma base;
- poucas sombras e poucas bordas.

**Não copiamos:**
- logo, ícones, ilustrações ou textos do Notion;
- a fonte dele;
- a paleta dele;
- nomes de funções dele, como "database", "peek" ou "page".

Tudo usa a nossa marca:
- as cores do Dino;
- a fonte Figtree (SIL OFL);
- ícones lucide (ISC);
- o mascote.

**Mantém (não mude):**
- as rotas `/board`, `/calendar`, `/connect` e `?card=<id>`;
- o `data-no-draft` no campo do token;
- os 3 idiomas e as chaves `studio.*` já existentes (só acrescentamos chaves);
- os campos `platform`, `status`, `scheduled_date` e `source` (`web` | `mcp`);
- a checagem periódica, o toast "O Claude criou N cartões" e o dnd-kit;
- os nomes dos tokens de etapa que já estão no código (`--stage-idea`, `--stage-script`, `--stage-filming`, `--stage-editing`, `--stage-published`);
- a landing, que continua escura (§8).

---

## 0. Ordem de prioridade (faça em etapas; cada uma pode ir sozinha para a main)

| Etapa | O quê | Muda schema? | Impacto | Esforço |
|---|---|---|---|---|
| **E1** | Tokens claros e calmos, tipografia, menos sombra e borda (§1) | não | alto | P |
| **E2** | Barra lateral no lugar do header; base "Conteúdos" com abas Quadro/Calendário (§2, §3) | não | alto | M |
| **E3** | Cartão aberto como página centralizada, com propriedades e blocos (§5) | não | alto | M |
| **E4** | Cartões do quadro e do calendário no estilo novo, com o ícone padrão por rede (§4, §6) | não | médio | P |
| **E5** | Ícone escolhido pelo usuário (emoji) em cada cartão (§7) | **sim**, a coluna `icon` (Júlia) | médio | M |
| **E6** | Conectar ao Claude e auth no estilo novo (§9) | não | baixo | P |

Se só der para fazer uma etapa, faça a **E1 + E2** juntas: são elas que mudam a sensação.

---

## 1. E1 · Tokens, tipografia e superfícies

### 1.1 Cores do app (`apps/studio/src/app/globals.css`)
Valem só para o app e a auth do studio. A landing escura continua com os tokens atuais, porque ela usa o wrapper `.dark`.

| Token | Claro hoje | **Claro novo** | Escuro hoje | **Escuro novo** | Por quê |
|---|---|---|---|---|---|
| `--background` | `#FAFAF7` | `#FFFFFF` | `#0B0E0C` | `#161917` | página branca; o escuro fica menos preto |
| `--foreground` | `#111412` | `#2A2E2B` | `#F4F6F3` | `#E8EBE7` | texto menos duro (13,8:1 no branco) |
| `--card` | `#FFFFFF` | `#FFFFFF` | `#131714` | `#1C201D` | |
| `--muted` | `#F1F3EE` | `#F4F5F2` | `#1A1F1C` | `#222623` | hover e fundo de coluna |
| `--muted-foreground` | `#5C655F` | `#6B736D` | `#9BA59E` | `#9BA59E` | cinza suave, com 4,89:1 no branco e 4,58:1 na barra lateral (AA) |
| `--border` | `#E3E7E1` | `#ECEEEA` | `#262C28` | `#2A2F2B` | bordas quase invisíveis |
| `--input` | `#E3E7E1` | `#E3E6E1` | `#2E3530` | `#30362F` | o campo ainda precisa aparecer |
| `--sidebar` | `#F6F7F3` | `#F7F8F5` | `#0F1310` | `#121513` | |
| `--sidebar-accent` | `#EEFBF2` | `#ECEEE9` | `#15261B` | `#232724` | item ativo **cinza**, não verde |
| `--sidebar-accent-foreground` | `#1A6437` | `#2A2E2B` | `#7EDF9F` | `#E8EBE7` | |
| `--sidebar-border` | `#E3E7E1` | `#ECEEEA` | `#262C28` | `#232724` | |

- O verde (`--primary`) fica **só** no botão principal ("Novo"), no foco (`ring`), na etapa Publicado e no ponto "Ao vivo". Nenhum item de navegação é verde.
- Os tokens de etapa (`--stage-*`) e de rede não mudam.
- **Tema padrão do app:** `defaultTheme="light"` no `ThemeProvider` do studio (hoje é `system`). O escuro continua no menu do usuário. Pedido do dono: "fundo claro".

### 1.2 Tipografia
- **No app, tudo em Figtree.** A Bricolage (display) sai dos títulos do app e fica só na landing e no wordmark. É o que traz a "calma".
- Escala do app:

  | Uso | Classes |
  |---|---|
  | Título da página (`PageHeader` h1) | `font-sans text-[28px] leading-9 font-bold tracking-[-0.01em]` |
  | Título do cartão aberto | `font-sans text-[34px] leading-10 font-bold tracking-[-0.015em]` (mobile `text-[26px] leading-8`) |
  | Título de bloco (Gancho, Roteiro…) | `text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground` |
  | Texto de bloco | `text-[15px] leading-7` |
  | UI (menus, botões, propriedades) | `text-sm` |
  | Meta (datas, contagens) | `text-xs text-muted-foreground tabular-nums` |

- No `@layer base` do studio, troque `h1, h2 { @apply font-display }` por um `.font-display` explícito só na landing (`components/marketing/*`). No app, os `h1`/`h2` herdam `font-sans`.

### 1.3 Superfícies: menos sombra, menos borda
- **Regra:** dentro do app, nenhum `shadow-*` em superfície parada. A sombra aparece só no que flutua: o menu (`shadow-md`), o cartão sendo arrastado (`shadow-lg`) e a página do cartão (`shadow-xl`).
- `Card`/`BoardCard`: em vez de borda, usam `bg-card` sobre `bg-muted` e um anel fininho `ring-1 ring-border/70`. Sem `border`. No hover, `bg-muted/40`.
- Separadores: `border-border` (já mais claro). Cabeçalho de tabela e de coluna **sem** borda inferior, só com espaço.
- Raio: `rounded-md` (10px) nos cartões e `rounded-sm` (8px) em tags e chips. O raio grande (`rounded-2xl`) fica só na landing.
- Hover de linha e de item: `hover:bg-muted` com `transition-colors duration-100`. Nenhum hover move ou escala o elemento.

### 1.4 Tags (etapa e rede) no estilo "etiqueta"
- `StageBadge`: `inline-flex h-5 items-center gap-1 rounded-sm px-1.5 text-xs font-medium` + `style.badge` (os fundos pastéis de hoje). Ele perde o ícone por padrão (`showIcon={false}`); o ícone fica só no seletor de status.
- `PlatformChip`: **sem borda e sem pílula.** Fica `inline-flex items-center gap-1.5 text-xs text-muted-foreground`, com o ponto `size-1.5` + o nome. É uma informação, não um botão.

---

## 2. E2 · Barra lateral (substitui o `AppHeader` no `md+`)

```
┌───────────────────────┬──────────────────────────────────────────────────────────┐
│ [◉] Dino           «  │                                                          │
│ andy@example.test  ▾  │   (conteúdo da página)                                   │
│                       │                                                          │
│ 🔍 Buscar      ⌘K     │                                                          │
│ ＋ Novo cartão        │                                                          │
│                       │                                                          │
│ ESPAÇO                │                                                          │
│ ▦ Conteúdos           │  ← ativo em /board e /calendar                           │
│   ├ Quadro            │                                                          │
│   └ Calendário        │                                                          │
│ ⚡ Conectar ao Claude  ● │  ← ponto verde quando conectado                         │
│                       │                                                          │
│                       │                                                          │
│ ───────────────────── │                                                          │
│ 🌐 Português ▾        │                                                          │
│ ◐ Tema ▾              │                                                          │
│ [mascote pequeno]     │                                                          │
└───────────────────────┴──────────────────────────────────────────────────────────┘
```

### 2.1 Estrutura
- Layout do `(app)`: `div className="flex min-h-svh"` com `aside` (barra) + `main className="min-w-0 flex-1"`. O `AppHeader` sai do desktop e fica só no mobile (§2.4).
- `aside`: `sticky top-0 hidden h-svh w-60 shrink-0 flex-col bg-sidebar text-sidebar-foreground md:flex`. **Sem borda direita.** A diferença de tom (`#F7F8F5` vs `#FFFFFF`) já separa as áreas.
- Recolher: o botão `«` (`Button variant="ghost" size="icon-sm"`, `chevrons-left`, aria "Recolher barra lateral") alterna para `w-0` (com `overflow-hidden`). Quando recolhida, um botão `»` fica no topo esquerdo do `main`. Guarde o estado em `localStorage("studio.sidebar")`. **(corte se faltar tempo)**

### 2.2 Itens
- **Topo (conta):** um botão de largura total `h-12 px-3 flex items-center gap-2 rounded-sm hover:bg-sidebar-accent`, com `DinoMark size-6`, "Dino" (`text-sm font-semibold`) e, abaixo, o e-mail (`text-xs text-muted-foreground truncate`). Ele abre o mesmo `DropdownMenu` do `UserMenu` de hoje (Tema, Idioma, Sair).
- **Ações rápidas** (`px-2 space-y-0.5`):
  - "Buscar" (`search`): abre um `CommandDialog` que filtra os cartões pelo título (busca local na lista já carregada) e tem o atalho `⌘K`/`Ctrl K`. **(corte: se faltar tempo, o item não aparece)**
  - "Novo cartão" (`plus`): a mesma ação do `NewCardButton`.
- **Seção "Espaço"** (rótulo `px-3 pt-4 pb-1 text-xs font-medium text-muted-foreground`):
  - "Conteúdos" (`square-kanban`), com dois subitens recuados (`pl-8`): "Quadro" → `/board` e "Calendário" → `/calendar`.
  - "Conectar ao Claude" (`plug`) → `/connect`. À direita, um ponto `size-1.5 rounded-full bg-stage-published-dot` quando algum token foi usado há menos de 10 min (o mesmo dado do badge "Conectado").
- **Item da barra:** `flex h-8 items-center gap-2 rounded-sm px-3 text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent`. O ativo tem `bg-sidebar-accent font-medium text-sidebar-accent-foreground` e `aria-current="page"`. Os ícones são lucide `size-4 text-muted-foreground`, nunca emoji na navegação.
- **Rodapé** (`mt-auto px-2 pb-3 space-y-0.5`): o seletor de idioma (o mesmo `LanguageMenu`, no formato de item) e o Tema. Abaixo, o `DinoMascot pose="empty"` em 56 px com `opacity-90`. Ele é decorativo (`alt=""`) e some com `max-h-[640px]:hidden`.

### 2.3 Chaves novas (`studio.nav`)

| Chave | en | pt-BR | es |
|---|---|---|---|
| `space` | Workspace | Espaço | Espacio |
| `contents` | Content | Conteúdos | Contenidos |
| `search` | Search | Buscar | Buscar |
| `searchPlaceholder` | Search cards… | Buscar cartões… | Buscar tarjetas… |
| `searchEmpty` | No cards found. | Nenhum cartão encontrado. | No se encontraron tarjetas. |
| `collapse` | Collapse sidebar | Recolher barra lateral | Contraer barra lateral |
| `expand` | Expand sidebar | Abrir barra lateral | Expandir barra lateral |

### 2.4 Mobile (abaixo de `md`)
- O header atual continua (`h-14`), com dois ajustes: fundo `bg-background` sem blur e sem `border-b`, e um botão `menu` à esquerda que abre a mesma barra num `Sheet side="left" className="w-72 p-0 bg-sidebar"`.
- A `BottomNav` continua igual (rotas e rótulos), mas com o item ativo em `text-foreground font-semibold` e um ponto `size-1 bg-foreground` em cima do ícone, sem verde.

---

## 3. E2 · A base "Conteúdos": Quadro e Calendário como abas

O topo de `/board` e `/calendar` passa a ser **o mesmo componente** (`ContentsHeader`), e as abas trocam de rota.

```
   🦖  Conteúdos                                               (· Ao vivo)
   Tudo o que você vai criar, do gancho ao publicado.

   ▦ Quadro   ▤ Calendário                       Rede ▾   ＋ Novo ▾
   ───────────────────────────────────────────────────────────────────
   (visão)
```

- Contêiner: `mx-auto w-full max-w-[1400px] px-6 pt-10 md:px-12 md:pt-14`. É o "muito espaço em branco".
- **Ícone da base:** o `DinoMark` em 40 px, acima do título (`mb-3`). O mascote faz o papel do ícone da página.
- **Título:** "Conteúdos" (h1 da §1.2). **Descrição:** `text-sm text-muted-foreground mt-1`.
- **Linha de visões** (`mt-6 flex items-center gap-1 border-b`):
  - As abas são `Link`s com `role="tab"`, dentro de `role="tablist"` e com `aria-label` "Visões". Cada aba é `relative h-9 px-2 text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5`, com o ícone `square-kanban` / `calendar-days` `size-4`. A ativa fica `text-foreground font-medium` com um traço `after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:bg-foreground`.
  - À direita (`ml-auto flex items-center gap-1`):
    - **"Rede"**: o filtro deixa de ser um `ToggleGroup` aberto e vira um `Button variant="ghost" size="sm"` com `list-filter`. Ele abre um `DropdownMenu` com `DropdownMenuCheckboxItem` por rede (ponto + nome) e "Limpar". Com um filtro ativo, o botão vira "TikTok, YouTube" (no máximo 2 nomes e depois "+1"), com `bg-muted`. O filtro continua na URL (`?net=`).
    - **"Novo"**: `Button size="sm"` (o verde, o único da tela), com o `plus`.
  - O indicador **"Ao vivo"** sobe para a linha do título, à direita (`text-xs`).
- Na visão Calendário, a barra "‹ Hoje › · período · Semana|Mês" fica **abaixo** da linha de visões, em `mt-4`, com botões `ghost` em vez de `outline`.

### 3.1 Chaves novas (`studio.contents`)

| Chave | en | pt-BR | es |
|---|---|---|---|
| `title` | Content | Conteúdos | Contenidos |
| `description` | Everything you'll create, from hook to published. | Tudo o que você vai criar, do gancho ao publicado. | Todo lo que vas a crear, del gancho a la publicación. |
| `views` | Views | Visões | Vistas |
| `filterNetwork` | Network | Rede | Red |
| `new` | New | Novo | Nueva |
| `clear` | Clear | Limpar | Quitar |

---

## 4. E4 · Quadro

```
   Ideia 4        Roteiro 2       Gravação 1      Edição 0        Publicado 3
   ┌───────────┐  ┌───────────┐  ┌───────────┐                    ┌───────────┐
   │🎵          │  │▶️          │  │📸          │   ＋ Novo          │✍️          │
   │3 erros que│  │Rotina de  │  │Bastidores │                    │Thread: o  │
   │todo inic… │  │manhã…     │  │da gravação│                    │que aprendi│
   │· TikTok   │  │· YouTube  │  │· Instagram│                    │· X        │
   │Ter, 16 dez│  │Qui, 18 dez│  │Sex, 19 dez│                    │Seg, 15 dez│
   └───────────┘  └───────────┘  └───────────┘                    └───────────┘
   ＋ Novo         ＋ Novo         ＋ Novo                           ＋ Novo
```

- **Colunas sem caixa:** sem `bg-muted/50`, sem borda e sem raio. Cada coluna é só `w-64 shrink-0 flex flex-col gap-1.5`. O fundo da página é o fundo das colunas.
- **Cabeçalho da coluna** (`h-8 flex items-center gap-2 px-1`): o `StageBadge` (a etiqueta pastel, §1.4) + a contagem `text-xs text-muted-foreground tabular-nums`. O `+` sai do cabeçalho.
- **"＋ Novo" no pé da coluna:** `Button variant="ghost" size="sm" className="justify-start text-muted-foreground w-full"`, que cria um cartão com essa etapa. A chave de aria `board.addIn` continua a mesma.
- **Coluna-alvo ao arrastar:** `bg-muted/60 rounded-md`. Coluna vazia: um ghost "＋ Novo" e, ao arrastar, uma área `h-20 rounded-md bg-muted/60` (sem tracejado).
- **`BoardCard`:** `rounded-md bg-card p-3 ring-1 ring-border/70 hover:bg-muted/40 cursor-grab`, sem sombra.
  - Linha 1: o **ícone** do cartão, `text-xl leading-none` (§7.1).
  - Linha 2: o título, `mt-2 text-sm font-semibold leading-5 line-clamp-3`.
  - Linhas de propriedades (`mt-2 space-y-1 text-xs text-muted-foreground`):
    - o `PlatformChip` sem borda;
    - a data;
    - o `sparkles size-3` do `source = mcp` no fim da linha da data.
  - O gancho **sai** do cartão do quadro. A página do cartão mostra o gancho, e o quadro fica mais limpo.
  - **Atrasado:** a data fica em `text-[var(--stage-filming-fg)]` com `clock-alert size-3`. Use o mesmo tom âmbar e avermelhado das etapas, **não** o `text-destructive`, porque vermelho é só para erro de campo.
- **Arrastando:** o fantasma fica `shadow-lg ring-1 ring-border rotate-1`, e a origem fica `opacity-30`. Os anúncios para leitor de tela e o teclado não mudam.

---

## 5. E3 · Cartão aberto como página

Ele continua abrindo por `?card=<id>`. Muda a forma: em vez de `Sheet` estreito à direita, vira uma **página centralizada**.

```
┌──────────────────────────────────────────────────────────────────────────┐
│ ⤢  ‹ ›                                   Salvo ✓    ···    ✕             │  barra h-11
│                                                                          │
│        🎵                                                                │  ícone 56px
│        3 erros que todo iniciante comete                                 │  título 34px
│                                                                          │
│        ◷ Status        [Roteiro]                                         │
│        ◎ Rede          · TikTok                                          │
│        ▦ Data          Ter, 16 de dez.                                   │
│        ✦ Origem        Criado pelo Claude                                │
│        ──────────────────────────────────────────────                    │
│        GANCHO                                                            │
│        Você está errando isso desde o 1º vídeo.                          │
│                                                                          │
│        ROTEIRO                                                           │
│        Cena 1: close no rosto…                                           │
│        Cena 2: …                                                         │
│                                                                          │
│        LEGENDA                                         142 / 2.200       │
│        …                                                                 │
│                                                                          │
│        NOTAS                                                             │
│        Escreva notas, links e referências…                               │
└──────────────────────────────────────────────────────────────────────────┘
```

### 5.1 Contêiner
- `Dialog` (não `Sheet`). `DialogContent`: `max-w-[880px] w-[calc(100vw-2rem)] h-[calc(100svh-4rem)] p-0 gap-0 overflow-hidden rounded-lg shadow-xl ring-1 ring-border/60 bg-background`. O overlay é `bg-foreground/20` (mais leve que o padrão).
- **Mobile:** em tela cheia (`h-svh w-screen max-w-none rounded-none`).
- **Barra do topo** (`h-11 px-3 flex items-center gap-1 text-sm text-muted-foreground`, sem borda):
  - à esquerda, os botões `ghost size="icon-sm"`:
    - `chevron-up`/`chevron-down` com aria "Cartão anterior"/"Próximo cartão": navegam na ordem da visão atual (**corte se faltar tempo**);
  - à direita:
    - o indicador "Salvando…/Salvo/Não foi possível salvar" (sem mudança);
    - `···` (`ellipsis`), um `DropdownMenu` com "Copiar link do cartão" e "Excluir cartão" (`text-destructive`). O botão de excluir **sai do rodapé** e fica aqui;
    - `✕` (fechar).
- **Corpo:** `overflow-y-auto` e, dentro, a coluna de leitura `mx-auto w-full max-w-[680px] px-6 pb-24 md:px-14`.

### 5.2 Ícone e título
- Ícone: `button` de 56 px (`text-[44px] leading-none rounded-md hover:bg-muted p-1 -ml-1`). Ele mostra o ícone do cartão (§7) e, na E5, abre o seletor.
  - Antes da E5, ele **não** é botão: é só o emoji padrão da rede, com `aria-hidden`.
- Título: o `Textarea` sem borda atual, com as classes da §1.2 (`border-0 shadow-none px-0 focus-visible:ring-0 resize-none [field-sizing:content] placeholder:text-muted-foreground/60`) e o placeholder "Sem título".
  - Ao pressionar Enter, o foco vai para o bloco Gancho (sem quebrar a linha).

### 5.3 Propriedades (lista, não grade de selects)
- `dl className="mt-6 space-y-0.5 text-sm"`. Cada linha é `grid grid-cols-[148px_1fr] items-center min-h-8`:
  - `dt`: `flex items-center gap-2 text-muted-foreground`, com ícone lucide `size-4` (Status `circle-dot`, Rede `at-sign`, Data `calendar`, Origem `sparkles`);
  - `dd`: o valor como um **botão fantasma** `h-8 -ml-2 px-2 rounded-sm hover:bg-muted text-left` que abre o `Popover`/`Select` atual. O `SelectTrigger` fica sem borda (`border-0 shadow-none bg-transparent`).
- **Valores:**
  - Status mostra o `StageBadge`;
  - Rede, o ponto e o nome;
  - Data, a data longa do idioma ou "Vazio" (`text-muted-foreground/70`). O `Input type="date"` continua, mas dentro de um `Popover`. O "Limpar" fica dentro do popover;
  - Origem é só leitura: "Criado pelo Claude" ou "Criado por você" (chaves `card.byClaude`/`card.byYou` já existentes).
- `hr className="my-6 border-border"` antes dos blocos.

### 5.4 Blocos (gancho, roteiro, legenda, notas)
- Cada bloco é `section className="group mt-8 first:mt-0"`:
  - **Título do bloco:** `h2` com as classes da §1.2 (o rótulo em caixa alta pequena). À direita, só na Legenda, fica o contador `text-xs tabular-nums text-muted-foreground`, que já existe.
  - **Texto:** `Textarea` **sem borda e sem fundo**: `border-0 shadow-none bg-transparent px-0 py-1 text-[15px] leading-7 resize-none [field-sizing:content] focus-visible:ring-0 placeholder:text-muted-foreground/60 whitespace-pre-wrap`. No foco, aparece um traço à esquerda (`focus-visible:shadow-[inset_2px_0_0_var(--primary)] focus-visible:pl-3 transition-[padding]`), para a pessoa saber onde está escrevendo sem ver uma caixa.
  - O gancho tem um destaque leve, porque é a frase mais importante: `text-[17px] leading-7 font-medium`.
- **Placeholders** (substituem os atuais `card.*Ph`; as chaves continuam as mesmas, só muda o texto):

  | Chave | en | pt-BR | es |
  |---|---|---|---|
  | `card.titlePlaceholder` | Untitled | Sem título | Sin título |
  | `card.hookPh` | Write the first line, the one that stops the scroll… | Escreva a primeira frase, a que segura quem está rolando o feed… | Escribe la primera frase, la que detiene el scroll… |
  | `card.scriptPh` | Write the script, scene by scene… | Escreva o roteiro, cena por cena… | Escribe el guion, escena por escena… |
  | `card.captionPh` | Write the caption for the post… | Escreva a legenda do post… | Escribe la descripción de la publicación… |
  | `card.notesPh` | Notes, links and references… | Notas, links e referências… | Notas, enlaces y referencias… |

- **Não** viramos editor de blocos de verdade (sem "/", sem arrastar blocos, sem markdown). São os 4 campos fixos com cara de página. O texto continua como texto puro e **nunca** é renderizado como HTML.
- O aviso "O Claude atualizou este cartão." continua no mesmo lugar, logo abaixo da barra do topo, como `Alert` neutro (`bg-muted border-0`).
- O rodapé com origem e "atualizado há…" sai. A origem vai para as propriedades, e o "atualizado há 2 min" vai para o `title` do indicador "Salvo".

### 5.5 Criar cartão
- Abre a mesma página vazia, com o foco no título e as propriedades já preenchidas: status da coluna, data do dia, rede da última usada.
- O cartão é criado quando o título deixa de estar vazio (ao sair do campo ou depois de 800 ms). **Some o botão "Criar cartão"**, para ficar igual ao fluxo do caderno. Se o título estiver vazio ao fechar, nada é criado e nenhum aviso aparece.
  - Se a Helena preferir manter o botão, por segurança contra cartões criados sem querer, ele fica na barra do topo como `Button size="sm"` "Criar".

### 5.6 Chaves novas (`studio.card`)

| Chave | en | pt-BR | es |
|---|---|---|---|
| `empty` | Empty | Vazio | Vacío |
| `origin` | Source | Origem | Origen |
| `more` | More actions | Mais ações | Más acciones |
| `copyLink` | Copy card link | Copiar link do cartão | Copiar enlace de la tarjeta |
| `linkCopied` | Link copied. | Link copiado. | Enlace copiado. |
| `prev` | Previous card | Cartão anterior | Tarjeta anterior |
| `next` | Next card | Próximo cartão | Tarjeta siguiente |

---

## 6. E4 · Calendário

- **Grade sem caixa pesada:** `grid grid-cols-7` com linhas finas (`divide-x divide-y divide-border` dentro de `border-t border-l`), sem `rounded-2xl` e sem `bg-border`/`gap-px`. As células são brancas.
- Cabeçalho dos dias: fica **fora** das células, numa linha própria, `text-xs text-muted-foreground font-medium pb-2`, com o nome curto ("Seg", "Ter"…).
- Número do dia dentro da célula: `text-xs text-muted-foreground tabular-nums` no canto superior direito. Hoje: `size-6 rounded-full bg-[var(--blush)] text-white font-semibold` (o vermelho-coral do mascote, como marcador de "hoje"; ele **não** é erro e só aparece aqui).
  - **Conferir o contraste** do branco no `#FF8A7A` (fica perto de 2,4:1). Se a Helena ou a Beatriz reprovarem, use `bg-foreground text-background`.
- `CalendarChip`: `w-full text-left rounded-sm px-1.5 py-1 text-xs hover:bg-muted flex items-center gap-1.5`, com o ícone do cartão em `text-sm` e o título `truncate font-medium`. **Sem borda e sem badge de etapa.** A etapa vira só um ponto `size-1.5` à direita (com `title` = nome da etapa e `sr-only` com o nome).
- A faixa "Sem data" ganha o título de bloco da §1.2 ("SEM DATA") e chips iguais.
- Mês: as mesmas regras, com células `min-h-28`. O "+2 mais" continua.
- Mobile/agenda: os títulos dos dias em `text-sm font-semibold`, e as listas com os mesmos chips, em largura total e `py-2`.

---

## 7. Ícone do cartão

### 7.1 Padrão por rede (E4, sem schema)
Até a E5, o ícone sai da rede. São emojis do sistema, não logos:

| `platform` | Emoji | Por quê |
|---|---|---|
| `tiktok` | 🎵 | vídeo curto com música |
| `youtube` | ▶️ | vídeo |
| `instagram` | 📸 | foto e reels |
| `x` | ✍️ | texto curto |

- Num mapa em `lib/ui/studio-labels.ts` (`PLATFORM_EMOJI`). O ícone é sempre `aria-hidden`, porque a rede já está escrita ao lado.
- Os emojis dependem do sistema; no Mac da demo, aparecem em cor. Não use imagens de emoji de terceiros.

### 7.2 Ícone escolhido (E5, **precisa de migration**)
- **Pedido à Júlia** (migration *up* só, sem reset):
  - `alter table public.content_cards add column icon text check (icon is null or char_length(icon) between 1 and 16);`
  - ela pode ficar nula: nulo = o padrão da rede;
  - expor `icon` no `mcp_card_json` e aceitar no criar e no atualizar das RPCs do MCP. O Caio documenta o campo como opcional ("um emoji").
  - O app aceita **só um grafema de emoji** (validar com `Intl.Segmenter` + `/\p{Extended_Pictographic}/u`). Texto comum é recusado. A Júlia decide se valida também no banco.
- **Seletor** (o clique no ícone da página, §5.2): um `Popover` `w-72` com:
  - uma grade `grid-cols-8 gap-1` de **40 emojis curados**, de botões `size-8 rounded-sm hover:bg-muted text-xl`;
  - "Remover" (volta ao padrão);
  - um campo "Colar emoji" (`Input` pequeno).
  - Sem biblioteca de picker: é mais rápido e fica sem dependência nova.
- **Lista curada** (sugestão; dá para ajustar):
  - 🎬 🎥 📹 🎙️ 🎧 🎵 ▶️ 📸
  - ✍️ 📝 💡 🔥 ⭐ 🎯 📌 📅
  - 🍳 🏋️ 🎮 💻 📚 ✈️ 🛍️ 💄
  - 🐶 🌱 ☕ 🍕 😂 🤔 😍 🙌
  - 💬 📣 🧪 🛠️ 💰 🦖
- Chaves novas: `card.icon` "Icon/Ícone/Ícono", `card.iconRemove` "Remove/Remover/Quitar", `card.iconPaste` "Paste an emoji/Colar emoji/Pegar un emoji", `card.iconInvalid` "Use a single emoji./Use um emoji só./Usa un solo emoji.".

---

## 8. Landing

- **Fica como está** (escura, Bricolage, `shadow-glow`). Ela é marketing, e o contraste com o app claro é intencional.
- Um ajuste só, opcional: na demo animada do herói, o mini quadro ganha o estilo novo da §4 (colunas sem caixa, ícones, etiquetas), para o que a landing mostra bater com o app.

---

## 9. E6 · Conectar ao Claude e auth

- `/connect`: o mesmo cabeçalho de página da §3, com o ícone `plug` em 40 px no lugar do `DinoMark`. A largura de leitura fica em `max-w-[720px]`.
  - Os passos perdem o círculo verde e viram um número `text-sm font-semibold text-muted-foreground` + o título de bloco.
  - A tabela de tokens fica sem bordas verticais, com o cabeçalho em `text-xs text-muted-foreground font-medium` e as linhas `h-11 hover:bg-muted`.
  - Os blocos de código ficam `bg-muted rounded-md` sem borda.
  - **Não muda:** o token aparece uma vez só, o `data-no-draft`, o "Copiar com meu token" e o aviso âmbar.
- Auth: o fundo do formulário vira `bg-background` (branco), e o painel do mascote continua escuro. É só herdar os tokens da E1.

---

## 10. Aceite visual (o que vou conferir em cada etapa)
1. **E1:** o app abre claro por padrão. Não sobra nenhuma sombra em superfície parada. O verde aparece só no "Novo", no foco, em Publicado e no "Ao vivo". O texto cinza passa no AA (conferir com o axe da Beatriz).
2. **E2:** a barra lateral mostra Conteúdos → Quadro/Calendário e Conectar. As abas Quadro e Calendário trocam de rota sem perder o filtro `?net=`. No mobile, o menu abre a barra e a barra inferior continua funcionando.
3. **E3:** `?card=<id>` abre a página centralizada. Esc fecha. Os 4 blocos não têm caixa, mas mostram o foco. As quebras de linha do Claude são preservadas. Excluir fica no `···`.
4. **E4:** o quadro tem colunas sem caixa e cartões sem sombra, com ícone, título, rede e data. O calendário tem linhas finas e chips com ícone. Arrastar continua com mouse, toque e teclado.
5. **E5:** o ícone escolhido aparece no quadro, no calendário e na página. O ícone criado pelo Claude (MCP) também aparece. Texto comum é recusado.
6. **Os 3 idiomas cabem:** "Conectar ao Claude" na barra de 240 px, "Contenidos" e "Grabación" nas etiquetas, e "Buscar tarjetas…" na busca.
7. **375 px:** sem rolagem horizontal da página (a do quadro continua intencional).
