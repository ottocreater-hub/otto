# Otto novo: guia visual

Para Pedro (`feat/app-visual`) e Caio (`feat/landing-nova`). Completa o plano em `docs/planos/otto-novo.md`.

- Textos novos nos três idiomas: [`otto-novo-textos.json`](otto-novo-textos.json), já com o caminho das chaves. Junte aos arquivos de `apps/studio/messages`. O que não está lá continua como hoje.
- Prévias em claro e escuro: pasta compartilhada `otto-novo/previas/`. Mostram proporção e cor. Se a prévia e este texto divergirem, vale este texto.

## Cinco regras

1. O conteúdo aparece mais que a moldura. Antes de pôr uma borda, tente espaço ou um fundo `muted`.
2. Roxo só para a ação principal, o item ativo, links e o dia de hoje.
3. Cada informação aparece uma vez. Etapa é um ponto de 8 px com o nome, nunca faixa mais etiqueta.
4. Sombra só no que flutua: menu, janela, painel, cartão sendo arrastado e a prévia da landing.
5. Sem vidro, desfoque, brilho, degradê ou reflexo.

## Tokens

Pedro faz **um primeiro commit só com tokens, fonte e botão** e avisa Caio, que parte dele. Só Pedro mexe em `globals.css`.

Troque os valores em `:root` e junte `.dark` e `html.dark` num bloco `.dark` só: app e landing passam a ter o mesmo escuro.

```css
:root {
  --radius: 0.75rem;
  --background: #ffffff;
  --foreground: #1d1b22;
  --card: #ffffff;
  --card-foreground: #1d1b22;
  --popover: #ffffff;
  --popover-foreground: #1d1b22;
  --primary: #6d3fe0;
  --primary-hover: #5f34c9;
  --primary-foreground: #ffffff;
  --secondary: #f5f4f7; /* botão neutro, chip, bloco dentro de janela */
  --secondary-foreground: #1d1b22;
  --muted: #f5f4f7; /* coluna do quadro, bloco sobre a página */
  --muted-foreground: #6a6573;
  --accent: #f1ecfe;
  --accent-foreground: #5f2fd0;
  --link: #5f2fd0;
  --destructive: #c62828;
  --destructive-foreground: #ffffff;
  --warning: #9a5200; /* atrasados */
  --success: #1f7a43; /* conectado, salvo */
  --border: #e9e7ed;
  --input: #d6d2dd;
  --ring: #6d3fe0;
  --sidebar: #f7f6f9;
  --sidebar-foreground: #1d1b22;
  --sidebar-primary: #6d3fe0;
  --sidebar-primary-foreground: #ffffff;
  --sidebar-accent: #eae8ee;
  --sidebar-accent-foreground: #1d1b22;
  --sidebar-border: #e9e7ed;
  --sidebar-ring: #6d3fe0;
  --stage-idea-dot: #e0a100;
  --stage-script-dot: #3b82f6;
  --stage-filming-dot: #ec6a55;
  --stage-editing-dot: #0891b2;
  --stage-published-dot: #25a454;
  --float: 0 1px 2px rgb(29 27 34 / 0.06), 0 12px 32px -8px rgb(29 27 34 / 0.16);
}

.dark {
  --background: #17141d;
  --foreground: #f1eff5;
  --card: #2a2533;
  --card-foreground: #f1eff5;
  --popover: #221e2a;
  --popover-foreground: #f1eff5;
  --primary: #ab8ffb;
  --primary-hover: #bda7fc;
  --primary-foreground: #1a0b3d;
  --secondary: #2a2533;
  --secondary-foreground: #f1eff5;
  --muted: #1f1b27;
  --muted-foreground: #a8a2b4;
  --accent: #2b2144;
  --accent-foreground: #c4b1fd;
  --link: #c4b1fd;
  --destructive: #ff8a80;
  --destructive-foreground: #1a0606;
  --warning: #f3b65b;
  --success: #7edf9f;
  --border: #2d2836;
  --input: #453d54;
  --ring: #ab8ffb;
  --sidebar: #131019;
  --sidebar-foreground: #f1eff5;
  --sidebar-primary: #ab8ffb;
  --sidebar-primary-foreground: #1a0b3d;
  --sidebar-accent: #262130;
  --sidebar-accent-foreground: #f1eff5;
  --sidebar-border: #2d2836;
  --sidebar-ring: #ab8ffb;
  --stage-idea-dot: #f5c451;
  --stage-script-dot: #60a5fa;
  --stage-filming-dot: #ff8a7a;
  --stage-editing-dot: #22b8d6;
  --stage-published-dot: #3ecf74;
  --float: 0 0 0 1px rgb(255 255 255 / 0.07), 0 16px 40px -8px rgb(0 0 0 / 0.6);
}
```

No `@theme inline`:

```css
--color-primary-hover: var(--primary-hover);
--color-warning: var(--warning);
--color-success: var(--success);
--shadow-float: var(--float);
--font-sans: var(--font-inter), ui-sans-serif, system-ui, sans-serif;
--font-display: var(--font-inter), ui-sans-serif, system-ui, sans-serif;
--font-logo: var(--font-fredoka), var(--font-inter), sans-serif;
```

- **No escuro, `muted` some dentro de janela.** Sobre `popover`, use `secondary`.
- **Contraste:** calculado para os textos nestes fundos, todos acima de 4,5:1. O roxo antigo com branco dava 4,23.
- **Botão principal:** hoje fica verde ao passar o mouse, sobra da marca antiga. Use `hover:bg-primary-hover active:bg-primary-hover` nos dois temas. Apague `--color-dino-100` e `--color-dino-600`.
- **Apague** `--shadow-glow` depois que a landing deixar de usar (Caio avisa).
- **Barra do navegador:** `themeColor` vira `#ffffff` no claro e `#17141d` no escuro. Remova o `viewport` próprio de `(marketing)/layout.tsx`.
- **LinkedIn no escuro:** `text-[#0A66C2] dark:text-foreground`. O azul da marca não se lê no fundo escuro.

## Letra

Uma família só: **Inter**. Saem Figtree e Bricolage Grotesque. Fredoka fica só no logo e JetBrains Mono só em comandos e endereços.

```ts
const inter = Inter({ subsets: ["latin"], axes: ["opsz"], variable: "--font-inter", display: "swap" });
```

| Uso | Tamanho/linha | Peso | Espaço entre letras |
|---|---|---|---|
| Título da landing | 72/76, celular 44/48 | 600 | -0.04em |
| Título de seção da landing | 56/60, celular 36/40 | 600 | -0.035em |
| Subtítulo da landing | 21/30, celular 18/27 | 400 | -0.012em |
| Título da tela | 34/40, celular 30/36 | 600 | -0.022em |
| Título do cartão aberto | 26/32 | 600 | -0.02em |
| Título de seção | 20/26 | 600 | -0.014em |
| Data sob o título | 17/24 | 400 | -0.01em |
| Texto | 15/22 | 400 | -0.006em |
| Menu, botão, título de cartão | 14/20 | 500 (menu parado: 400) | -0.006em |
| Apoio | 13/18 | 400 | 0 |
| Rede e data no cartão | 12/16 | 400 | 0 |

Campos de texto usam 16 px no celular, para o iPhone não dar zoom. Contagens usam `tabular-nums`. Nada de texto em maiúsculas.

## Medidas e movimento

- **Espaços:** 4, 8, 12, 16, 24, 40, 56. Entre seções da tela, 40. Entre seções da landing, 128 (celular 80).
- **Raios:** item de menu 8, botão e campo 10, cartão 12, coluna 16, painel e janela 20. Na landing, botões em pílula.
- **Alturas:** botão 36, campo de formulário 44, item de menu 34, botão da landing 48. No celular, toda área de toque tem pelo menos 44.
- **Botões:** principal roxo; neutro `secondary` sem borda; discreto só com texto `link`. Um principal por tela.
- **Foco:** contorno de 2 px em `ring`, com 2 px de distância, sem transparência.
- **Tempo:** cor 150 ms, menu e janela 200 ms, painel lateral 250 ms, curva `--ease-dino`. Anime só opacidade e posição.
- **Movimento reduzido:** troca imediata, sem deslocamento nem entrada em sequência.
- **Ícones:** 18 px no menu, 16 em botão, 24 na barra do celular. Linear por padrão, Bold Duotone roxo no item ativo. Falta `SearchIcon` (Solar `Magnifier`) em `icons.tsx`.

## App (Pedro)

### Barra lateral, 248 px

De cima para baixo:

1. Conta (mascote, nome, seta). **Idioma e tema só neste menu.**
2. Buscar, com `⌘K` ou `Ctrl K` à direita, e Novo cartão.
3. Hoje, Quadro, Calendário, sem os títulos "Espaço" e "Conteúdos". Em Hoje, a contagem de atrasados é só o número em `warning`, com `overdueCount` como nome acessível.
4. No rodapé, Conectar ao Claude, com ponto `success` quando conectado.

Sai o mascote triste. Ativo: fundo `sidebar-accent`, peso 500, ícone duotone. A barra se separa pelo fundo, sem borda. No celular continua a barra de baixo com quatro itens; Buscar vira uma lupa no topo.

### Busca, `⌘K` / `Ctrl K`

Janela de 600 px a 15% do topo, raio 20, `shadow-float`. No celular ocupa a tela toda. Grupos, nesta ordem: Cartões (até 8, com logo da rede e etapa), Ações (Novo cartão, trocar tema), Ir para. Sem resultado, mostre a frase e a opção Criar cartão “texto digitado”. Setas, Enter e Esc funcionam; o foco volta para onde estava. O atalho também vale com um campo focado; nenhum editor usa essa tecla hoje.

### Hoje

Coluna de 720 px, 56 px acima do título. Ordem:

1. Título e data. Sai a linha de resumo.
2. Primeiros passos, quando houver.
3. **Atrasados**, só se existirem: 3 linhas, "Ver mais n" e, à direita do título, "Trazer todos para hoje" (a partir de 2).
4. **Para hoje**, juntando gravar e publicar. Vazio vira uma linha: "Nada marcado para hoje."
5. Próximos dias, com o dia em texto pequeno.

Tudo vazio: mantenha o "Dia livre" atual, sem borda tracejada.

**Linha, 60 px, separada por um fio:** círculo de 22 px, título, e abaixo logo + Gravar ou Publicar + atraso em `warning`. Sem etiqueta de etapa e sem o botão Gravado.

- O círculo faz o que o botão fazia, com "Desfazer". Borda `muted-foreground` a 80%, área de toque de 44 px, nome acessível `markRecordedLabel` ou `markPublishedLabel`. Se o cartão já passou da etapa, não há círculo, só o espaço dele.
- **Remarcar** só em atrasados: Hoje, Amanhã, Escolher data. No celular vira ícone de calendário com `rescheduleLabel`.
- Item de gravar muda `record_date`; item de publicar muda `scheduled_date`. Nunca os dois.
- "Trazer todos" inclui os escondidos em "Ver mais". "Desfazer" devolve a data original de cada um. Se parte falhar, o aviso diz quantos.
- Em `rescheduled`, `{date}` é sempre dia e mês ("23 de dez."), nunca "amanhã".

### Quadro

- Cabeçalho: título, Rede e Novo. Saem mascote, descrição e abas; o menu já leva às duas telas. O aviso de atualização só aparece quando a conexão cai.
- Coluna: fundo `muted`, raio 16, 8 px de margem interna, 12 entre colunas. Topo com ponto, nome e contagem. **Sem faixa colorida.**
- Cartão: fundo `card`, raio 12, 12 px por dentro, 8 entre cartões, sem borda nem sombra. Título em até 3 linhas; embaixo, rede à esquerda e data à direita. Atrasado em `warning`, não vermelho, com o texto `card.overdue` para leitor de tela.
- Mostre uma data só: a próxima ação. "Gravar 22 dez" antes de gravar, a data de publicar depois.
- Mouse: fundo muda de leve. Arrastando: `shadow-float`, sem girar. Coluna de destino: fundo `accent`.
- Coluna vazia: só o fundo. "Arraste um cartão para cá" aparece durante o arraste.

### Calendário

- O mês é o título ("Dezembro 2026", ano em `muted-foreground`). À direita: setas, Semana/Mês, Hoje, Rede, Novo.
- Só fios horizontais. Sem caixa em volta de cada dia. Colunas `minmax(0, 1fr)`.
- Hoje: número num círculo `primary` de 26 px. Dias de outro mês: número em `muted-foreground`, sem opacidade.
- Item de 24 px, fundo `secondary`, raio 6, ponto da etapa e título cortado. Gravação leva o ícone de vídeo antes do título e mantém `recordChip` como nome acessível.

### Cartão lateral

- Painel solto: 520 px, 12 px de distância das bordas, raio 20, `popover`, `shadow-float`. No celular, tela cheia.
- Topo: Salvo à esquerda; abrir página, mais e fechar à direita.
- Etapa, Rede, Gravar em e Publicar em: rótulo de 128 px em `muted-foreground` e valor ao lado, linhas de 38 px, sem borda. Fundo `secondary` ao passar o mouse e no foco.
- Gancho, Roteiro, Legenda, Notas e Imagens: título 15/600 e texto direto na superfície. 28 px entre blocos.
- A página do cartão usa o mesmo desenho, em coluna de 720 px.

### Conectar

Os textos e a ordem são os da Júlia, em `feat/mcp-remoto-email`. Aqui muda só o visual.

- Coluna de 720 px. Três passos com número em `muted-foreground` e título de seção, sem caixas; 40 px entre eles.
- Comando e endereço em bloco `muted`, raio 12, letra mono 13, botão Copiar dentro. O texto quebra linha, sem rolagem lateral.
- Conectado: uma linha no topo com ponto `success` e o último uso.
- Os blocos avançados ficam fechados, no fim.

### Login e cadastro

- Duas metades. Formulário de 360 px à esquerda; à direita, painel `muted` de raio 20 com o Otto de capa (320 px) e o lema. Segue o tema da pessoa, sem escuro forçado.
- Título 32/38. Campos com borda `input` de 1 px, altura 44, rótulo em cima. Erro embaixo do campo, em `destructive`.
- No celular some o painel; logo em cima.
- `auth.betaClosed` continua para quando o cadastro estiver fechado.

## Landing (Caio)

Segue o tema da pessoa: tire o `.dark` fixo do layout e o `dark` dos menus de idioma. Largura de 1120 px. A estrutura lembra a do openbot.run; textos, imagens e identidade são do Otto. Os rótulos em cima dos títulos (`howEyebrow`, `placeEyebrow`, `faqEyebrow`) saem.

1. **Cabeçalho.** 64 px, sólido, na largura toda, sem pílula nem desfoque. Um fio aparece ao rolar. Logo, Como funciona, Recursos, Dúvidas, idioma, Entrar e Criar conta. Com sessão aberta, fica o botão que já existe.
2. **Título.** `chip` como texto simples. `title1` e `title2`, com o Otto (0.92em, sem moldura) antes do nome, tudo em `foreground`. Subtítulo, Começar (`/signup`), Ver como funciona (âncora) e as cinco logos com `networks` como texto acessível.
3. **Prévia interativa.** Descrita abaixo.
4. **Oito braços. Uma agenda só.** Otto de 380 px de um lado; do outro, título, texto e cinco botões de etapa. O botão troca pose e frase (200 ms, 8 px de deslocamento). Começa em Gravação. Use `aria-pressed` e anuncie a frase com `aria-live="polite"`.

   | Etapa | Pose | Frase |
   |---|---|---|
   | Ideia | `couldnt-test` | `funIdea` |
   | Roteiro | `issues` (incluir no tipo `MascotPose`) | `funScript` |
   | Gravação | `scanning` | `funRecording` |
   | Edição | `found-bug` | `funEditing` |
   | Publicado | `hero` | `funPublished` |

5. **Como funciona.** `howTitle` e três colunas sem caixa: número, título, texto.
6. **Recursos.** `placeTitle` e blocos `muted`, raio 20, sem borda: Quadro e Calendário em cima (metade cada); Hoje, Cartão completo e Conectado ao Claude embaixo (um terço cada). Ícone duotone de 28 px. Nos dois de cima, um pedaço real da interface, feito em HTML.
7. **Dúvidas.** Título à esquerda, cinco perguntas à direita, separadas por fios.
8. **Chamada final.** Fundo `muted`, raio 20. Otto de 160 px, `ctaTitle`, Começar.
9. **Rodapé.** O atual, mais `iconCredit`. Links: `https://www.figma.com/community/file/1166831539721848736` (Solar) e `https://creativecommons.org/licenses/by/4.0/`.

### Prévia interativa

Janela de raio 20, `background`, `shadow-float`. Em cima: `previewNote`, abas Quadro/Calendário e Recomeçar. Embaixo: `askLabel`, três pedidos e a resposta em `aria-live="polite"`. Tudo fica na memória da página: nenhum pedido à internet, nada salvo.

Sete cartões, um por dia da semana atual, de segunda a domingo:

| Dia | Texto | Rede | Etapa |
|---|---|---|---|
| Seg | `demo1` | TikTok | Ideia |
| Ter | `demo2` | TikTok | Gravação |
| Qua | `demo3` | YouTube | Gravação |
| Qui | `demo4` | Instagram | Edição |
| Sex | `demo5` | X | Roteiro |
| Sáb | `demo6` | LinkedIn | Publicado |
| Dom | `demo7` | YouTube | Ideia |

- **Monta minha semana:** abre Calendário, esvazia e põe os sete de volta, 60 ms entre cada. Responde `reply1`.
- **Passa o vídeo de quarta para sexta:** abre Calendário e move `demo3`. Responde `reply2`. Se já moveu, só repete a resposta.
- **O que falta gravar?:** abre Quadro e contorna em `ring` o que está em Ideia, Roteiro ou Gravação. Responde `reply3` com a contagem do momento.
- **Arrastar** muda a etapa. Pelo teclado, use as mesmas teclas do quadro real.
- **Celular:** uma coluna por vez, rolando só dentro da janela. A página nunca rola de lado.

`demoLabel`, `demoUser`, `demoClaude`, `demoYou` e `demoAi` deixam de ser usados; apague dos três idiomas.

**Não prometer:** preço ou "grátis" (o dono não definiu), publicar nas redes, tempo de configuração, número de usuários, depoimentos, outras IAs.

## Primeiros passos

Os textos do Caio em `feat/onboarding` estão aprovados nos três idiomas. Ajuste só o visual:

- **Tela inicial, 2 passos:** coluna de 480 px no centro, Otto de 120 px, título 34/40, "Passo 1 de 2" em `muted-foreground`. Pular sempre visível no alto à direita.
- **Opções:** blocos `muted`, raio 12, 56 px. Escolhida: fundo `accent`, texto `accent-foreground` e visto à direita, para não depender só da cor.
- **Lista na tela Hoje:** bloco `muted`, raio 16, sem borda, três linhas com o mesmo círculo da tela Hoje. Feito: círculo `primary` com visto e texto em `muted-foreground`. Some ao concluir ou dispensar.

## Conferir antes de entregar

- Claro e escuro, nos três idiomas, em 1360 e 375 px, sem rolagem lateral da página.
- Só com o teclado: menu, busca, Remarcar, prévia e etapas do Otto.
- Movimento reduzido ligado.
- Nenhum uso restante de `shadow-glow`, `backdrop-blur`, `font-display` com outra fonte, `dino-100` ou `dino-600`.
