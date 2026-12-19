# Otto: painel e página do card, tela "Hoje" e vidro

O visual do plano `docs/planos/otto-hoje-pagina-vidro.md` (Helena). Os nomes técnicos (`record_date`, `/cards/<id>`, `/today`, sem `@ui-sdk`) seguem o plano. Quem implementa é o Pedro.

**Princípio, no estilo Apple:** fundo branco limpo, muito espaço, títulos grandes e firmes, um só roxo (#8b5cf6) para a ação principal e para o "hoje". Na dúvida, tire.

Textos: a tabela do §5 e o JSON pronto em a pasta compartilhada da equipe (`dino/otto-card-hoje-copy.json`). São chaves sob `studio.*`, em en, es e pt-BR.

---

## 1. Painel lateral (Sheet) e botão "Abrir página"

O painel é a **olhada rápida**: clicou no card, ele abre. A página é para **escrever com calma**.

```
┌──────────────────────────────────────────┐
│ [◱ Abrir página]              Salvo   ✕  │  cabeçalho (vidro, §4)
│                                          │
│ Título grande do conteúdo                │  text-2xl font-semibold tracking-tight
│                                          │
│ Etapa        ● Roteiro                   │  linhas de propriedade
│ Rede         TikTok                      │  (rótulo text-muted-foreground w-28)
│ Gravar em    sex, 19 dez                 │
│ Publicar em  seg, 22 dez                 │
│ ──────────────────────────────────────── │
│ Imagens  ▢ ▢ ▢ ＋                         │
│ Gancho   …                               │
│ Roteiro  (até 6 linhas, rola dentro)     │
│ Legenda · Notas                          │
└──────────────────────────────────────────┘
```

- **Largura:** `sm:max-w-[520px]`, `px-6`, com `space-y-6` entre os blocos.
- **Cabeçalho:** à esquerda o botão **"Abrir página"** (`variant="ghost" size="sm"`, ícone `Maximize2`, texto visível a partir de `sm` e só o ícone no celular, com `aria-label={t("card.openPage")}`). À direita ficam "Salvo" e o ✕. O título sai do cabeçalho e vira o primeiro campo do corpo, grande e sem borda (input "invisível", `border-0 shadow-none px-0 focus-visible:ring-0`, com sublinhado roxo só no foco).
- **"Abrir página"** é um `<Link href="/cards/<id>">`. Cmd ou Ctrl+clique abre em outra aba, de graça. Antes de navegar, o salvamento pendente é feito na hora, sem esperar os 800 ms.
- **Propriedades** em linhas, no estilo Notion: rótulo à esquerda, valor clicável à direita (`h-9`, `hover:bg-muted/60 rounded-md`). Não usar `Field` com rótulo em cima.
- **"Gravar em"** fica logo acima de **"Publicar em"**, os dois com o mesmo seletor de data de hoje. Se gravar cai depois de publicar, aparece abaixo uma linha `text-xs text-amber-700 dark:text-amber-400` com `card.recordAfterPublish`. É só um aviso: nada bloqueia.
- **Card novo** (`?card=new`): sem "Abrir página".
- **Teclado:** o Esc fecha, como hoje.

## 2. Página própria do card (`/cards/<id>`)

```
┌───────────────────────────────────────────────────────────────────┐
│ ← Voltar para Quadro                         Salvo    ···         │ barra do topo (vidro ao rolar)
├───────────────────────────────────────────────────────────────────┤
│                                                                   │
│   Título grande do conteúdo                                       │ text-4xl/5xl, tracking-tight
│   Criado pelo Claude · ontem                                      │ text-sm text-muted-foreground
│                                                                   │
│   Gancho ─────────────────────────┐   ┌ Propriedades ───────────┐ │
│   A primeira frase…               │   │ Etapa      ● Roteiro    │ │
│                                   │   │ Rede       TikTok       │ │
│   Roteiro                         │   │ Gravar em  sex, 19 dez  │ │
│   (área grande, cresce sozinha,   │   │ Publicar   seg, 22 dez  │ │
│    text-base leading-7)           │   └─────────────────────────┘ │
│                                   │   ┌ Imagens ────────────────┐ │
│   Legenda          120 / 2200     │   │ ▢ ▢                     │ │
│   Notas                           │   │ ▢ ▢   (2 colunas)       │ │
│                                   │   └─────────────────────────┘ │
└───────────────────────────────────────────────────────────────────┘
```

- **Grade:** `mx-auto max-w-6xl px-6 lg:px-10 py-10 lg:py-14`, com `lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-12`. O texto fica à esquerda, com no máximo `max-w-[68ch]`. À direita, uma coluna `lg:sticky lg:top-20` com as propriedades e as imagens.
- **Celular:** uma coluna só. Primeiro título, depois propriedades, imagens e textos.
- **Título:** `font-display text-4xl lg:text-5xl font-semibold tracking-tight`, mesmo input "invisível" do painel.
- **Textos** (Gancho, Roteiro, Legenda, Notas): rótulo `text-sm font-medium text-muted-foreground`. A caixa não tem borda até o hover ou o foco (`border-transparent hover:border-border focus-visible:border-ring`) e cresce com o conteúdo (`field-sizing-content`, mínimo de 3 linhas e de 10 no Roteiro). O contador da Legenda fica à direita do rótulo.
- **Coluna da direita:** a primeira caixa é `rounded-xl ring-1 ring-border/70 p-4`, com as mesmas linhas de propriedade do painel. A segunda são as imagens, em grade de 2 colunas com miniaturas maiores, usando o mesmo bloco da spec `imagens.md`.
- **Barra do topo:** `sticky top-0 h-14`.
  - À esquerda, `← cardPage.backTo` com o nome da tela de origem (Quadro, Calendário ou Hoje). Se a pessoa chegou por um link direto, a barra mostra `← Voltar` e leva ao quadro.
  - À direita: "Salvo" e o menu `···` (`cardPage.actions`), com Copiar link e Excluir cartão. Excluir usa o diálogo que já existe e depois volta à tela de origem.
- **Erro e não encontrado:** usam a tela de não encontrado que já existe (`card.notFound`). Se a carga falhar, mostrar `cardPage.loadError` com "Tentar de novo".

## 3. Tela "Hoje" (`/today`, primeira tela depois do login)

```
┌──────────────────────────────────────────────────────┐
│ Hoje                                                 │ text-4xl/5xl font-semibold tracking-tight
│ quinta-feira, 18 de dezembro                         │ text-lg text-muted-foreground
│ 2 para gravar · 1 para publicar                      │ text-sm
│                                                      │
│ ● Gravar hoje                                     2  │ título de seção text-xl font-semibold
│ ┌──────────────────────────────────────────────────┐ │
│ │ ♪ Receita de 5 minutos   Roteiro    [✓ Gravado]  │ │ linha h-14
│ │ ▶ Review do fone         Gravação   [✓ Gravado]  │ │
│ └──────────────────────────────────────────────────┘ │
│ ● Publicar hoje                                   1  │
│ ● Atrasados                                       1  │ só aparece se houver
│   … Gravação atrasada 2 dias                         │
│ ● Próximos dias                                      │
│   Amanhã                                             │ subtítulo do dia
│   ♪ Dança nova     [Gravar]                          │
│   seg, 22 dez                                        │
│   ▶ Review do fone [Publicar]                        │
└──────────────────────────────────────────────────────┘
```

- **Página:** `mx-auto max-w-3xl px-6 py-10 lg:py-16`, com `space-y-12` entre as seções. A data é formatada com `Intl.DateTimeFormat(locale, {weekday:"long", day:"numeric", month:"long"})`. O resumo usa `today.summary`.
- **Ordem das seções:** Gravar hoje, Publicar hoje, Atrasados, Próximos dias. As regras estão no plano §4. A seção Atrasados some se estiver vazia. As outras mostram uma linha vazia discreta (`today.emptyRecord` e outras), sem ilustração.
- **Dia livre:** com tudo vazio, aparece um bloco central com o Otto pequeno (`size-24`), `today.allClearTitle`, `today.allClearText` e o botão "Novo cartão" (`card.new`).
- **Seção:** título `text-xl font-semibold`, com a contagem à direita em `text-muted-foreground tabular-nums`. A bolinha à esquerda é roxa em Gravar, na cor da etapa Publicado em Publicar e âmbar em Atrasados.
- **Linha:** um `button` inteiro que abre o painel (`?card=<id>` em `/today`).
  - Altura `h-14 px-4`, com divisórias finas (`divide-y`) dentro de uma caixa `rounded-xl ring-1 ring-border/70`.
  - Conteúdo: ícone da rede, título (`font-medium`, truncado) e badge da etapa. Fora de Gravar hoje e Publicar hoje entra também o selo `today.tagRecord` ou `today.tagPublish` (vidro, §4).
  - Em Atrasados, o selo vira o texto `today.lateRecord` ou `today.latePublish` em âmbar. Não usar vermelho: atraso não é erro.
- **Ação rápida** (opcional, se o prazo apertar): em Gravar hoje, o botão `today.markRecorded` move o card para **Edição**. Em Publicar hoje, `today.markPublished` move para **Publicado**.
  - Visual: `variant="outline" size="sm"` com ícone `Check`.
  - Depois do clique: toast `today.markedRecorded` com `today.undo` e saída suave da linha. Em erro, toast `today.markError`.
- **Próximos dias:** agrupar por dia. O subtítulo é `today.tomorrow` ou a data curta (`weekday:"short", day, month:"short"`). Se não houver nada, mostrar `today.emptyUpcoming`.
- **Menu:** "Hoje" (`nav.today`, ícone `Sun`) é o primeiro item da barra lateral e da barra do celular. Se houver atrasados, aparece um número pequeno âmbar à direita do item, com `aria-label` em `today.overdueCount`.

### Gravação no calendário

- **Chip de publicação:** fica como hoje.
- **Chip de gravação:** contorno tracejado roxo, fundo claro e ícone de câmera.
  - Classes: `border border-dashed border-primary/50 bg-primary/5 text-foreground`. O ícone é `Video` `size-3` em `text-primary`.
  - `aria-label`: `cal.recordChip`. O chip de publicação recebe `cal.publishChip`.
- **Mesmo card nos dois dias:** aparece duas vezes, uma em cada dia, com o chip certo. Clique abre o painel.
- **Legenda** (`cal.legend`) na barra do calendário, à direita: `[▭ tracejado] Gravar   [▬] Publicar`, em `text-xs text-muted-foreground`, com os textos `today.tagRecord` e `today.tagPublish`.
- **Card do quadro:** se tiver `record_date` e a etapa for idea, script ou recording, ganha uma linha pequena `🎥 Gravar sex, 19 dez` (ícone `Video` e `text-xs`). Se estiver atrasado, fica em âmbar.

## 4. Onde usar o vidro, e onde não

O plano manda copiar só os arquivos sem `@ui-sdk` (`glass-layer`, `glass-card`, `glass-badge` e, se der, `glass-action-button` + `glass-sweep`). Por isso o vidro é um **`GlassLayer` por baixo dos nossos componentes shadcn**. Regra da Apple: **o vidro fica só na camada que flutua sobre o conteúdo** (navegação e controles), nunca no conteúdo.

**Usar (5 pontos):**

| # | Onde | Como |
|---|---|---|
| V1 | Barra lateral (desktop) | Flutuante: `m-2 rounded-2xl`, com o conteúdo passando por trás ao rolar. Itens sem fundo; o ativo leva `bg-primary/10 text-primary`. |
| V2 | Barra do celular | Flutuante embaixo: `mx-3 mb-[max(env(safe-area-inset-bottom),12px)] rounded-full h-14`, só com ícones e um rótulo curto. |
| V3 | Cabeçalho do painel e barra do topo da página do card | Na página, o vidro só aparece depois de rolar 8 px; no topo, a barra é transparente. |
| V4 | Botão principal "Novo cartão" | Vidro com tom roxo (`tinted`) e texto branco. Só ele, um por tela. |
| V5 | Selos Gravar/Publicar na tela "Hoje" | `glass-badge` pequeno, com tom roxo em Gravar e neutro em Publicar. |

**Não usar:** cards do quadro, colunas, chips do calendário, corpo do painel, campos de texto, diálogos de excluir, toasts (continua o sonner, para não ter dois sistemas), telas de login e cadastro, landing.

**Regras do vidro:**
- **Legibilidade:** texto sobre vidro com contraste de pelo menos 4,5:1 no claro e no escuro. Se não der, aumentar a opacidade do fundo.
- **Fallback:**
  - Com `prefers-reduced-transparency: reduce` ou sem WebGL2, usar `bg-background/95` mais `ring-1 ring-border`.
  - Com `prefers-reduced-motion`, a biblioteca já cai para CSS simples. Conferir os dois casos.
- **Quantidade:** no máximo 2 superfícies de vidro visíveis ao mesmo tempo, além dos selos.
- **Escuro:** `ring-white/10`. **Claro:** `ring-black/5`. Sombra única e suave: `shadow-[0_8px_30px_rgb(0_0_0/0.08)]`.

## 5. Textos

Chaves sob `studio.*`. Muda o valor de uma chave que já existe: `card.date` passa de "Data" para "Publicar em". O resto é novo. Reaproveitadas: `card.new`, `card.notFound`, `card.delete` e `board.retry`.

| Chave | pt-BR | en | es |
|---|---|---|---|
| `nav.today` | Hoje | Today | Hoy |
| `card.openPage` | Abrir página | Open page | Abrir página |
| `card.openPageHint` | Abrir em página própria | Open as a full page | Abrir en una página propia |
| `card.date` | Publicar em | Publish on | Publicar el |
| `card.recordDate` | Gravar em | Record on | Grabar el |
| `card.recordAfterPublish` | A gravação está marcada para depois da publicação. | Recording is set for after the publish date. | La grabación está programada para después de la publicación. |
| `card.properties` | Propriedades | Properties | Propiedades |
| `card.morePreview` | Continuar na página | Continue on the page | Seguir en la página |
| `cardPage.back` | Voltar | Back | Volver |
| `cardPage.backTo` | Voltar para {place} | Back to {place} | Volver a {place} |
| `cardPage.actions` | Mais ações | More actions | Más acciones |
| `cardPage.copyLink` | Copiar link | Copy link | Copiar enlace |
| `cardPage.linkCopied` | Link copiado. | Link copied. | Enlace copiado. |
| `cardPage.createdAt` | Criado {date} | Created {date} | Creado {date} |
| `cardPage.loadError` | Não foi possível abrir este cartão. | We couldn't open this card. | No se pudo abrir esta tarjeta. |
| `today.title` | Hoje | Today | Hoy |
| `today.summary` | {record, plural, =0 {Nada para gravar} one {# para gravar} other {# para gravar}} · {publish, plural, =0 {nada para publicar} one {# para publicar} other {# para publicar}} | {record, plural, =0 {Nothing to record} one {# to record} other {# to record}} · {publish, plural, =0 {nothing to publish} one {# to publish} other {# to publish}} | {record, plural, =0 {Nada que grabar} one {# para grabar} other {# para grabar}} · {publish, plural, =0 {nada que publicar} one {# para publicar} other {# para publicar}} |
| `today.recordToday` | Gravar hoje | Record today | Grabar hoy |
| `today.publishToday` | Publicar hoje | Publish today | Publicar hoy |
| `today.overdue` | Atrasados | Overdue | Atrasados |
| `today.upcoming` | Próximos dias | Next few days | Próximos días |
| `today.tagRecord` | Gravar | Record | Grabar |
| `today.tagPublish` | Publicar | Publish | Publicar |
| `today.lateRecord` | Gravação atrasada {days, plural, one {# dia} other {# dias}} | Recording {days, plural, one {# day} other {# days}} late | Grabación atrasada {days, plural, one {# día} other {# días}} |
| `today.latePublish` | Publicação atrasada {days, plural, one {# dia} other {# dias}} | Publishing {days, plural, one {# day} other {# days}} late | Publicación atrasada {days, plural, one {# día} other {# días}} |
| `today.markRecorded` | Gravado | Recorded | Grabado |
| `today.markPublished` | Publicado | Published | Publicado |
| `today.markedRecorded` | {title} foi para Edição. | {title} moved to Editing. | {title} pasó a Edición. |
| `today.markedPublished` | {title} foi para Publicado. | {title} moved to Published. | {title} pasó a Publicado. |
| `today.undo` | Desfazer | Undo | Deshacer |
| `today.markError` | Não foi possível atualizar o cartão. Tente de novo. | We couldn't update the card. Try again. | No se pudo actualizar la tarjeta. Inténtalo de nuevo. |
| `today.tomorrow` | Amanhã | Tomorrow | Mañana |
| `today.emptyRecord` | Nada para gravar hoje. | Nothing to record today. | Nada que grabar hoy. |
| `today.emptyPublish` | Nada para publicar hoje. | Nothing to publish today. | Nada que publicar hoy. |
| `today.emptyUpcoming` | Nada marcado para os próximos 7 dias. | Nothing planned for the next 7 days. | Nada programado para los próximos 7 días. |
| `today.allClearTitle` | Dia livre | A free day | Día libre |
| `today.allClearText` | Nada para gravar nem publicar. Que tal pedir ao Claude para planejar a semana? | Nothing to record or publish. Why not ask Claude to plan your week? | Nada que grabar ni publicar. ¿Y si le pides a Claude que planifique tu semana? |
| `today.overdueCount` | {count, plural, one {# atrasado} other {# atrasados}} | {count, plural, one {# overdue} other {# overdue}} | {count, plural, one {# atrasado} other {# atrasados}} |
| `today.loadError` | Não foi possível carregar o seu dia. | We couldn't load your day. | No se pudo cargar tu día. |
| `cal.recordChip` | Gravar: {title} | Record: {title} | Grabar: {title} |
| `cal.publishChip` | Publicar: {title} | Publish: {title} | Publicar: {title} |
| `cal.legend` | Legenda | Legend | Leyenda |

Formato validado com `intl-messageformat`: 126 mensagens, 0 erros.

## 6. Aceite visual (eu confiro)

1. Clicar num card abre o painel; "Abrir página" leva a `/cards/<id>`; voltar retorna à tela de origem.
2. A página tem duas colunas no desktop e uma no celular, com título grande e campos sem borda até o foco.
3. "Gravar em" fica logo acima de "Publicar em"; gravar depois de publicar só mostra o aviso âmbar.
4. "Hoje" é a tela inicial, com as 4 seções na ordem certa, o estado de dia livre e os atrasados em âmbar (nunca vermelho).
5. No calendário, a gravação é tracejada roxa com câmera e a legenda aparece.
6. O vidro está só nos 5 pontos do §4 e funciona no claro, no escuro, com movimento reduzido e no celular.
