# Otto: página do card, visão "Hoje" e Liquid Glass

Pedido do dono (via Fernando, 18/12):

1. Ao clicar num card, abre o painel lateral. Dentro do painel, um botão abre uma página própria do card.
2. Uma visão de "o que gravar hoje", com a programação de criação e gravação.
3. Elementos da biblioteca Liquid Glass (liquidglass.onemorethink.dev), com um visual mais Apple.

Executores: **Júlia** (banco, shared, rotas `/api/mcp`, conector) e **Pedro** (telas, i18n, vidro). Marina manda o desenho ao Pedro e a mim. Helena revisa, faz o merge na `main` local e troca a :3000.

Modo rápido, a pedido do dono:
- Verificações essenciais: typecheck, build, pgTAP do que mudou no banco e testes do conector.
- Sem rodada de QA.
- A segurança não muda por causa da pressa: RLS, nenhum segredo no cliente, nenhuma dependência nova de npm sem eu ver.

Fora deste plano (fica para depois):
- lembrete por e-mail ou notificação de "grave hoje";
- horário de gravação (só o dia);
- arrastar no calendário para mudar a data de gravação.

## 1. Banco: data de gravação (Júlia)

Migration `supabase/migrations/20261220000100_creators_record_date.sql`. Aplicar só com `pnpm exec supabase migration up`: sem db:reset e sem stop/start.

- `alter table public.content_cards add column record_date date;` (pode ser nula). Sem regra que obrigue gravar antes de publicar: a tela só avisa.
- Índice `content_cards_record_idx on (user_id, record_date) where record_date is not null`.
- Grants por coluna, como os que já existem: `grant insert (record_date), update (record_date) on public.content_cards to authenticated;`. O RLS de linha fica como está.
- `mcp_card_json`: acrescentar `'record_date', c.record_date`.
- `mcp_parse_card` (a versão mais nova está em `20261218000100_creators_linkedin_platform.sql`):
  - acrescentar a chave `record_date` à lista de chaves permitidas;
  - validar como `scheduled_date`: texto `YYYY-MM-DD`, data real, ou `null` para apagar;
  - em erro, `invalid_card` com detail `<onde>.record_date`.
- `mcp_create_cards`: gravar `record_date`.
- `mcp_update_card`: `record_date = case when v_p ? 'record_date' then ... else c.record_date end`.
- `mcp_list_cards`:
  - devolve `record_date` em cada card (já vem pelo `mcp_card_json`);
  - os filtros `p_from` e `p_to` continuam olhando só `scheduled_date`, para não mudar o comportamento atual;
  - aproveite o `create or replace` da versão de `20261219000200` (com imagens do Storage), sem perder nada dela.

pgTAP, num arquivo novo `supabase/tests/creators_record_date.test.sql`:
- `authenticated` grava e lê `record_date` só no próprio card; o RLS impede ver ou mudar o de outra pessoa.
- `anon` não tem grant.
- O MCP cria e atualiza `record_date`; `null` apaga; `"2026-02-30"` e `"amanhã"` dão `invalid_card`.
- `list_cards` devolve o campo.
- Dados de teste só com `@example.test`.

**Entregue ao Pedro logo cedo** o hash do commit só da migration (meta: 20 min). Ele precisa da coluna local para a tela.

## 2. Shared, rotas e conector (Júlia)

- `packages/shared/src/creators.ts`:
  - `record_date: string | null` em `Card`;
  - `record_date?: string | null` em `CardInput`;
  - `"record_date"` em `CARD_INPUT_KEYS`.
- Rotas `/api/mcp/*` do studio: o campo passa onde `scheduled_date` já passa, sem outra mudança.
- `apps/mcp`:
  - `cards.ts`: `record_date: dateSchema.nullable()` no card e opcional no input e no patch;
  - `tools.ts`:
    - `create_card`, `create_cards` e `update_card` aceitam `record_date`;
    - `move_card` aceita `record_date` (pode ser `null`), e "nada para mover" passa a ser sem status, sem `scheduled_date` e sem `record_date`;
    - na descrição das ferramentas: "`scheduled_date` = dia de PUBLICAR; `record_date` = dia de GRAVAR ou produzir. Ao planejar uma semana, marque os dois quando o criador disser quando grava";
  - `SERVER_INSTRUCTIONS`: uma frase sobre `record_date`;
  - testes do conector cobrindo os casos novos.
- **Não** mexer em DINO_TOKEN nem no prefixo `dino_`.

Pronto quando estes passarem:
- `pnpm check`;
- `pnpm db:test` (todos PASS);
- `pnpm mcp:build`.

Branch `feat/otto-record-date`, worktree `../Dino-wt/feat-otto-record-date`.

## 3. Página do card e painel (Pedro)

- Extrair o formulário de `card-sheet.tsx` para `components/studio/card-editor.tsx`. O mesmo editor serve ao painel e à página, sem lógica duplicada.
- Painel (Sheet):
  - visual da Marina;
  - no cabeçalho, botão **"Abrir página"** (ícone `Maximize2` ou `ExternalLink`) que leva a `/cards/<id>`;
  - não aparece em card novo (`?card=new`).
- Rota nova `app/[locale]/(app)/cards/[id]/page.tsx`:
  - página inteira, com voltar (para a tela de onde veio, ou o quadro), título grande, o editor em duas colunas no desktop (texto à esquerda; datas, rede, etapa e imagens à direita) e as imagens em tamanho maior;
  - os dados vêm do `CardsProvider` (cliente com RLS), sem caminho novo de servidor;
  - `id` que não é UUID, ou card que não existe ou não é da pessoa: tela de "card não encontrado".
  - Na página do card, o `CardSheet` global não abre.
- **Segurança:** acrescentar `"/cards"` e `"/today"` a `PROTECTED_PREFIXES` em `apps/studio/src/lib/auth/paths.ts`. Sem isso, a página abre sem login no proxy. Acrescentar também o teste em `layout.test.ts` ou `paths`.
- `card-url.ts`: `SHEET_ROUTES` passa a incluir `"/today"`.

## 4. Data de gravação e visão "Hoje" (Pedro)

- `lib/cards/model.ts`: `record_date` em `Card`, em `CardPatch` e em `CARD_COLUMNS`.
- Editor: campo **"Gravar em"** ao lado de **"Publicar em"**. Se gravar depois de publicar, só um aviso discreto.
- Rota `app/[locale]/(app)/today/page.tsx`, item **"Hoje"** como primeiro no menu lateral e na barra do celular (ícone `Sun` ou `Clapperboard`).
- "Hoje" é a data local do navegador, como o calendário já faz. Seções:

  | Seção | Regra |
  |---|---|
  | Gravar hoje | `record_date = hoje`, etapa ≠ published |
  | Publicar hoje | `scheduled_date = hoje`, etapa ≠ published |
  | Atrasados | `record_date < hoje` com etapa em idea/script/recording, ou `scheduled_date < hoje` com etapa ≠ published |
  | Próximos 7 dias | gravações e publicações de amanhã até hoje+7, agrupadas por dia |

  - Cada item mostra o título, a rede e a etapa, e um selo "Gravar" ou "Publicar".
  - Clique abre o painel.
  - Estado vazio amigável ("Nada para gravar hoje"), com botão de novo card.
  - As regras ficam em `lib/cards/today.ts`, com testes vitest (fronteira de dia, published fora, card sem data).
- Tela inicial: `DEFAULT_AFTER_LOGIN = "/today"`, e o redirect `/dashboard` em `next.config.ts` vai para `/today`. O quadro continua no menu.
- Calendário: o dia mostra as gravações com marca própria (ícone de câmera e cor ou contorno diferente da publicação), e a legenda explica as duas.
- i18n en, es e pt-BR para tudo.

## 5. Liquid Glass (Pedro)

Fonte: https://github.com/bilalgursen/liquid-glass, licença MIT.

- **Copiar só os arquivos que não importam `@ui-sdk/*`**, para `apps/studio/src/components/liquid-glass/`, como o autor pede ("copy verbatim").
- **Nenhuma dependência nova de npm.** `@ui-sdk/core` e `@ui-sdk/react` estão em beta e ficam fora; o lockfile não muda.
- Conjunto que basta:
  - `glass-layer.tsx`, `engine.ts`, `dom-snapshot.ts`;
  - `glass-card.tsx`, `glass-badge.tsx`;
  - se quiser, `glass-action-button.tsx` + `glass-sweep.ts`.
- Os botões e abas com vidro são os nossos, do shadcn, por cima de um `GlassLayer`, e não `glass-button` ou `glass-tabs`, que dependem de `@ui-sdk`.
- Colocar junto um `LICENSE` com o texto MIT original (Copyright (c) 2026 Bilal Abdullah Gürşen) e manter os comentários de licença nos arquivos.
- Onde usar, com moderação:
  - barra lateral e barra do celular;
  - cabeçalho do painel e da página do card;
  - botão principal "Novo card";
  - selos da visão "Hoje".
  - O vidro não vai no quadro inteiro nem nos cards.
- Roxo do Otto, temas claro e escuro.
- Respeitar `prefers-reduced-motion` e a falta de WebGL2: a biblioteca já cai para CSS simples. Confira os dois casos.
- Componentes `"use client"`. Se algum tocar em `window` ao importar, use `next/dynamic` com `ssr: false`.
- Sem fetch, WebSocket, eval ou `new Function`. Eu confiro no review, linha por linha, que os arquivos copiados são iguais aos do autor.

Pronto quando estes passarem:
- `pnpm check`;
- `pnpm build`;
- vitest de `today.ts`;
- a :3000 de teste do Pedro (uma porta dele, nunca a :3000) mostrando as três coisas, com claro, escuro e celular conferidos à mão.

Branch `feat/otto-hoje-ui`, worktree `../Dino-wt/feat-otto-hoje-ui`. Ela parte da `main` e faz merge do commit de migration da Júlia quando ele chegar.

## 6. Merge e demo (Helena)

1. Review de segurança:
   - grants e RLS da coluna;
   - `PROTECTED_PREFIXES`;
   - diff do Liquid Glass contra o registry do autor;
   - 0 `sb_secret` ou `service_role` no bundle.
2. Merge Júlia → Pedro na `main`.
3. `migration up`, `pnpm check`, `pnpm db:test`, `pnpm mcp:build`, `pnpm build`.
4. Troca da :3000 com aquecimento (`/today` passa a ser a tela inicial).
5. Resumo ao Fernando. O dono precisa reiniciar o Claude para o conector ver `record_date`.
