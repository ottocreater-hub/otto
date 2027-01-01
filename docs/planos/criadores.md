# Plano: plataforma de criadores (demo local, 16/12 às 7h)

> O verificador de sites ("scanner") saiu do código em 01/01/2027. As citações a ele, a `apps/web` e às specs antigas ficam como histórico.

**Autora:** Helena (Tech Lead), 16/12/2026, 01h20. **Pedido:** Fernando (msg 52e65bee). **Design:** Marina, `docs/design/studio/telas.md`.
**Meta:** o dono abre `http://localhost:3000`, cria conta, gera um token, liga o Claude e pede "monta minha semana de vídeos". Os cartões aparecem no quadro e no calendário em até 5 segundos, sem recarregar.

**Regras que não mudam com o prazo:**
- RLS em toda tabela; token pessoal só como hash; nenhum segredo no navegador nem em log; nenhuma service role no app.
- Sem push, sem deploy, sem conta paga, sem `db:reset`. A migration entra com `supabase migration up`.
- Dados de teste só com `@example.test`.
- O scanner (`apps/web`, `apps/worker`, `infra/`) está **congelado**: ninguém edita. As migrations novas são só aditivas.

## 1. Onde mora

```
apps/studio   Next 16 (cópia enxuta do apps/web: auth, i18n en/es/pt-BR, shadcn, marca). Porta 3000.  Pedro
  src/app/api/mcp/*      API do conector, autenticada pelo token pessoal                         Júlia
apps/mcp      servidor MCP stdio (@otto/mcp), build único em dist/otto-mcp.mjs                         Caio
supabase/migrations/20261216000100_creators_cards_tokens.sql  + supabase/tests/creators.test.sql      Júlia
```

- Raiz: `pnpm dev` e `pnpm build` sobem o studio. O scanner fica em `pnpm dev:web`.
- Mesmo Supabase local, mesmo Auth. A allowlist do beta continua ligada: o e-mail do dono precisa estar em `beta_allowlist`. Fernando combina com o dono, por SQL, sem mostrar o e-mail em chat.
- Fluxo de dados:

```
Claude (Desktop/Code) --stdio--> apps/mcp --HTTP localhost, Authorization: Bearer otto_...-->
  apps/studio /api/mcp/* --RPC com a chave publishable (anon)--> funções mcp_* (security definer, validam o hash)
Navegador --sessão Supabase + RLS--> content_cards / api_tokens (create_api_token, revoke_api_token)
```

O processo MCP **não** recebe chave nenhuma do Supabase, só o token pessoal e a URL do studio.

## 2. Banco (Júlia; rascunho revisado e aprovado com os ajustes abaixo)

Fica a migration já escrita em `feat/creators-db`:
- **`content_cards`**: `title`, `platform` (`tiktok|youtube|instagram|x`), `status` (`idea|script|recording|editing|published`), `scheduled_date` (`date`, sem hora), `hook`, `script`, `caption`, `notes`, `position`, `source` (`web|mcp`), `created_at`, `updated_at`.
  - RLS por `user_id = auth.uid()`; grants só por coluna.
  - O navegador não escolhe `user_id` nem `source`.
  - Teto de 2000 cartões por usuário.
- **`api_tokens`**:
  - o banco guarda só o `sha256`; o prefixo fica visível para o usuário reconhecer o token;
  - `revoked_at` marca a revogação; máximo de 10 tokens ativos;
  - o navegador lê só `id, name, prefix, created_at, last_used_at, revoked_at`;
  - criar e revogar só por RPC (`create_api_token(p_name)` devolve o token em claro **uma vez**; `revoke_api_token(p_id)`).
- **Funções `mcp_*`** (anon e authenticated podem executar; o token é a credencial): `mcp_whoami`, `mcp_list_cards`, `mcp_create_cards` (1 a 50 por chamada, tudo ou nada, até 300 por hora), `mcp_update_card`.
  - Qualquer token ruim dá o mesmo erro, `invalid_token` (28000).
  - A revogação vale na chamada seguinte, sem cache.

**Nomes de campo (decisão; vale para banco, API, MCP e UI):** `platform`, `scheduled_date` e `source` com os valores `web|mcp`. Caio troca `network` por `platform` e `date` por `scheduled_date`. Marina: o selo "via Claude" usa `source === "mcp"`. A ordem dentro da coluna existe (`position`), mas a UI pode só ordenar por ela, sem reordenar à mão.

**Ajustes antes do merge:**
1. pgTAP `creators.test.sql` precisa cobrir:
   - B não lê, não altera e não apaga o cartão de A;
   - anon não lê nenhuma das duas tabelas;
   - `token_hash` não pode ser lido por authenticated;
   - um token revogado ou de outro formato dá `invalid_token`;
   - o token de B não altera o cartão de A (`card_not_found`);
   - um lote com 51 cartões ou com um item inválido não cria nada;
   - o navegador não grava `source='mcp'`.
2. Constantes compartilhadas em `packages/shared/src/creators.ts`: `PLATFORMS`, `STATUSES` e os limites por campo (title 200, hook 500, script 20000, caption 5000, notes 10000, lote 50). Studio e MCP importam daqui.
3. Depois do `supabase migration up`, rodar `pnpm db:types` e commitar os tipos.

## 3. API do conector (Júlia, dentro de `apps/studio`)

Base: `http://localhost:3000/api/mcp`. Cada rota chama a RPC correspondente com o cliente Supabase **sem sessão**, usando a chave publishable. Não há service role.

| Método e rota | RPC | Corpo / query | Resposta 200 |
|---|---|---|---|
| `GET /whoami` | `mcp_whoami` | (nada) | `{ ok: true, cards: n, today: "YYYY-MM-DD" }` |
| `GET /cards` | `mcp_list_cards` | `?status&platform&from&to&limit` | `{ cards: Card[] }` |
| `POST /cards` | `mcp_create_cards` (lote de 1) | `CardInput` | `{ card: Card }` |
| `POST /cards/bulk` | `mcp_create_cards` | `{ cards: CardInput[] }` (1 a 50) | `{ cards: Card[] }` |
| `PATCH /cards/{id}` | `mcp_update_card` | `CardPatch` (pelo menos 1 chave) | `{ card: Card }` |

- `Card` tem `id, title, platform, status, scheduled_date, hook, script, caption, notes, source, created_at, updated_at`.
- `CardInput` exige `title` e `platform`; os outros campos são opcionais. Uma chave desconhecida é recusada.

**Regras da rota:**
- **Autenticação:** só `Authorization: Bearer <token>`. Cookie de sessão é ignorado e nunca autentica estas rotas. Sem o cabeçalho, ou com formato fora de `^otto_[0-9a-f]{64}$`: 401, sem chamar o banco.
- **Validação de entrada:** o corpo vai até 1 MB (`content-length` e leitura limitada). JSON inválido dá 400. Um `{id}` que não é UUID dá 404.
- **Erros:** o corpo é sempre `{ error: { code, message, field? } }`. Postgres → HTTP:
  - `28000` → 401 `invalid_token`;
  - `P0002` → 404 `card_not_found`;
  - `22023` → 400 `invalid_card` ou `invalid_filter`, com `field` vindo do `detail`;
  - `22007` ou `22008` → 400 `invalid_card`;
  - `P0001` `rate_limited` ou `card_limit_reached` → 429;
  - qualquer outro erro → 503 `unavailable`, sem a mensagem do banco.
- **Cabeçalhos:** `Cache-Control: no-store`. Sem CORS: nenhum `Access-Control-*`. O cliente é Node, não navegador.
- **Log:** nunca registrar o cabeçalho, o corpo nem o token. No máximo rota, status e duração.
- **`today`:** data local do servidor, para o Claude saber qual é "esta semana".
- **Testes (vitest):** mapeamento de erros, 401 sem token e com token malformado, corpo grande demais, nenhum `console.*` com o token.

## 4. Conector MCP (Caio, `apps/mcp`)

- **Configuração:** stdio; `OTTO_TOKEN` é obrigatório; `OTTO_API_URL` tem padrão `http://localhost:3000`. HTTP só para loopback, https para o resto, `redirect: "error"`. O rascunho já faz isso.
- **Log e erros:** log só em stderr, com o token mascarado. A mensagem de erro para o Claude nunca traz o token nem o corpo cru do servidor.
- **Ferramentas (contrato):**

| Ferramenta | Entrada | Chama |
|---|---|---|
| `list_cards` | `status?`, `platform?`, `from?`, `to?` (YYYY-MM-DD), `limit?` (1 a 200) | `GET /cards`; a resposta inclui `today` (de `/whoami`, ou a data local do processo) |
| `create_card` | `CardInput` | `POST /cards` |
| `create_cards` | `{ cards: CardInput[] }` (1 a 50) | `POST /cards/bulk` |
| `update_card` | `id` + campos opcionais (`scheduled_date: null` tira do calendário) | `PATCH /cards/{id}` |
| `move_card` | `id`, `status?`, `scheduled_date?` (pelo menos um) | `PATCH /cards/{id}` |

- **Descrições das ferramentas (em inglês):**
  - dizem os valores aceitos de rede e de status, o formato de data e o limite de 50 por lote;
  - dizem que o conteúdo (gancho, roteiro, legenda) deve ser escrito no idioma do usuário;
  - para "monte minha semana", o Claude deve usar `create_cards` com uma data por cartão.
- **Limites por campo:** os mesmos de `@otto/shared`, não um `MAX_TEXT` único.
- **Instalação** (README em `apps/mcp/README.md`, mais o texto que o Pedro mostra na `/connect`). Confira a sintaxe real no Mac com `claude mcp add --help`.
  - Claude Code: `claude mcp add otto -e OTTO_TOKEN=<token> -e OTTO_API_URL=http://localhost:3000 -- <node> <repo>/apps/mcp/dist/otto-mcp.mjs`
  - Claude Desktop: `~/Library/Application Support/Claude/claude_desktop_config.json` → `mcpServers.otto = { command: <node>, args: [<arquivo>], env: { OTTO_TOKEN, OTTO_API_URL } }`. Reiniciar o app.
  - `<node>` é o caminho **absoluto** do node: o Claude Desktop aberto pelo Finder não vê o PATH do terminal (nvm).
  - Avisar na tela que o token fica gravado nesse arquivo de configuração local.
- **Testes:** um teste de stdio com `initialize`, `tools/list` e `tools/call` contra uma API falsa. Também verificar que o token não aparece em stderr nem em mensagens de erro.

## 5. App (Pedro, `apps/studio`, conforme a spec da Marina)

- **Rotas (sem prefixo de idioma, como as rotas de app de hoje):**
  - `/board` é o quadro, `/calendar` é o calendário e `/connect` é o token e o conector;
  - `?card=<id>` abre o cartão em Sheet;
  - `/dashboard` redireciona para `/board`;
  - incluir as novas rotas na lista de rotas de app do `i18n/routing.ts` e no SessionGate.
- **Dados:**
  - o navegador lê e escreve `content_cards` com o cliente Supabase da sessão (RLS);
  - arrastar no quadro faz `update` de `status` e `position` (ponto médio), otimista, com rollback se falhar;
  - excluir pelo app é permitido;
  - o filtro por rede fica na URL (`?platform=tiktok,youtube`) e vale para quadro e calendário.
- **"Aparece sem recarregar":** usar **polling** (o Realtime está desligado no `config.jsonc`, e religá-lo exigiria reiniciar o stack):
  - a cada 4 s, com a aba visível, reler os cartões, ou só `max(updated_at)` e `count`, e atualizar a tela quando mudar;
  - reler também ao voltar o foco para a aba;
  - o toast "O Claude criou N cartões" conta os cartões novos com `source = 'mcp'`.
- **Datas:** `scheduled_date` é uma string `YYYY-MM-DD`. **Nunca** `new Date("YYYY-MM-DD")`, que lê como UTC e cai um dia antes no Brasil. Montar o calendário com aritmética de data local ou de strings. A semana começa na segunda.
- **`/connect`:**
  - **Gerar o token:** pelo `create_api_token` via RPC. O token fica só em memória do componente, com um botão de copiar.
  - **Instruções prontas:** os comandos do §4 já preenchidos com o token. O caminho do arquivo e o caminho do node vêm do servidor (`path.resolve(process.cwd(), "../mcp/dist/otto-mcp.mjs")` e `process.execPath`); não são segredo.
  - **Lista de tokens:** só prefixo e datas, com a ação de revogar.
  - **"Testar conexão":** opcional; corte se faltar tempo.
- **Proteção do token:** ele nunca vai para URL, localStorage, sessionStorage, rascunho de troca de idioma (`data-no-draft`), log ou analytics.
- **Conteúdo do cartão:** sempre texto (React escapa), nunca `dangerouslySetInnerHTML` nem markdown renderizado.
- **Landing (`/{en|es|pt}`):** "Sua IA planeja. O Otto organiza.", com um CTA para `/signup`. Só promessas verdadeiras: nada de "publica nas redes" nem "ChatGPT e Gemini" como prontos; no máximo "em breve".
- **Textos:** remover dos `messages/*.json` as chaves do scanner que a UI nova não usa. Os 3 idiomas precisam estar completos (o teste de mensagens já cobre).
- **Dependência nova:** `@dnd-kit/core` (e `@dnd-kit/sortable`, se usar) com versão **exata**, só no `apps/studio`.

## 6. Divisão, branches e ordem de merge

Cada um trabalha no próprio worktree em `../Otto-wt/<branch>`, sem push. Eu reviso e junto na `main` local nesta ordem:

| # | Branch | Quem | Base | Entrega |
|---|---|---|---|---|
| 1 | `feat/studio-base` (628cc72) | Pedro | main | esqueleto (já pronto; junto agora) |
| 2 | `docs/design-studio` | Marina | main | spec (junto agora) |
| 3 | `feat/creators-db` | Júlia | main | migration + pgTAP + `@otto/shared/creators` + db types |
| 4 | `feat/creators-api` | Júlia | main depois do #1 | `/api/mcp/*` + testes |
| 5 | `feat/mcp-server` | Caio | main | servidor + README + testes |
| 6 | `feat/studio-ui` | Pedro | main depois do #1 | quadro, calendário, cartão, `/connect`, landing |
| 7 | `qa/criadores` | Beatriz | main | roteiro + script e2e, e a execução no fim |

- Júlia aplica a migration agora com `supabase migration up`, para que Pedro e Caio testem contra o banco real antes do merge.
- Ninguém roda `db:reset`. Parar ou subir o stack só com autorização do Fernando.
- Em worktree novo, copiar `apps/web/.env.local` para `apps/studio/.env.local`. Não imprimir os valores.

**Horários-alvo (BRT):**
- 02h30: #3 e #4 no review;
- 03h00: #5;
- 04h30: #6 no review;
- 05h00: integração na main (eu);
- 05h00 às 06h15: QA da Beatriz;
- 06h15 às 06h45: correções;
- 06h45: congelamento e `pnpm build` + `pnpm start` na porta 3000.

**Subir a demo (passo da integração, decisão do Fernando):**

1. Na main: `pnpm install --frozen-lockfile`, `pnpm mcp:build`, `pnpm build`.
2. `pnpm start` na **:3000, com o host padrão**. Nunca `-H 127.0.0.1`: o rewrite do proxy vira externo e entra em loop de 308. O `apps/web` não sobe na 3000.
3. Não usar `next dev` na demo. A compilação a frio levou 25 s no primeiro PATCH e estourou o tempo do conector.
4. Antes de entregar, aquecer uma vez cada rota:
   - `/`, `/pt`, `/login`, `/board`, `/calendar`, `/connect`;
   - `/api/mcp/whoami`, `GET /api/mcp/cards`, `POST /api/mcp/cards/bulk`, `PATCH /api/mcp/cards/{id}`.
   As rotas da API podem receber um Bearer inválido: o 401 já compila a rota, sem criar dados.
5. Conferir `curl -s -o /dev/null -w "%{http_code} %{num_redirects}" -L --max-redirs 5 http://localhost:3000/login`: tem que dar `200 0`.
6. O conector tem timeout padrão de 30 s (Caio), configurável por `OTTO_TIMEOUT_MS`.

**Corte se atrasar (nesta ordem):**
1. arrastar no calendário;
2. "testar conexão";
3. contador da legenda e selo "via Claude";
4. mês no mobile;
5. visão de semana (o mês fica).

Nunca corto: RLS, token com hash, revogação, token fora de log e do cliente, quadro com arrastar, cartão criado pelo Claude aparecendo na tela.

## 7. Aceite da demo (Beatriz executa; o roteiro está em `docs/planos/criadores-roteiro-qa.md`)

1. **P0, fluxo principal:** cadastro, login, gerar token, `claude mcp add` (ou o Desktop) e "monta minha semana de vídeos". Os 7 cartões aparecem no quadro e no calendário em até 5 s. "Move X para gravação" e "passa Y para sexta" aparecem refletidos.
2. **P0, isolamento:** B não vê nem altera cartão de A (UI, API e MCP).
3. **P0, revogação:** um token revogado falha na chamada seguinte com 401 e uma mensagem clara para o Claude.
4. **P0, nenhum segredo vazado:** nada de token ou `sb_secret`/`service_role` em `.next/static`, em logs do Next e do MCP, no HTML, no localStorage ou na URL.
5. **P1, idiomas:** landing, auth, quadro, calendário e `/connect` em en, es e pt-BR, sem chave faltando.
6. **Gate de merge:** `pnpm check`, `pnpm format:check`, `pnpm build`, `pnpm db:test` e o grep de segredos no bundle do studio.
