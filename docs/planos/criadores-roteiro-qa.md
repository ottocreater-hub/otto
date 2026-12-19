# Plataforma de criadores: roteiro de QA curto (demo local)

**Autora:** Beatriz (QA), 15/12/2026. **Base:** `docs/planos/criadores.md` (Helena, §3 API, §4 MCP, §7 aceite). Nomes de campo: `platform` (`tiktok|youtube|instagram|x`), `status` (`idea|script|recording|editing|published`), `scheduled_date` (`YYYY-MM-DD`), `source` (`web|mcp`).
**Execução às 05h00 até 06h15 (BRT)**, em `http://localhost:3000`, Supabase local, **sem push, sem `db:reset`**. Usuários de teste só `@example.test`, prefixo `qa.criadores.`, apagados ao final. O Dino scanner está congelado: não mexo nele.

Prioridade: P0 é o que o dono vai ver na demo ou o que é segurança. Se o tempo apertar, corto de baixo para cima (P2 primeiro), nunca P0.

## 1. Como rodar

| Camada | Como | Cobre |
|---|---|---|
| `db` | `pnpm test:db` (pgTAP da Júlia) + minhas consultas SQL com `docker exec supabase_db_dino psql` | RLS, grants, hash do token |
| `api` | script Node `apps/studio/tests/e2e/criadores.e2e.mjs` (API em `/api/mcp/*`: `whoami`, `cards`, `cards/bulk`, `cards/{id}`) com usuários criados pela API admin do GoTrue | token, isolamento entre usuários, validações |
| `mcp` | o mesmo script abre `apps/mcp/dist/dino-mcp.mjs` por stdio com `DINO_TOKEN` e `DINO_API_URL` (JSON-RPC `initialize`, `tools/list`, `tools/call`), igual ao que o Claude faz | contrato das ferramentas, erros, logs |
| `ui` | navegador (375, 768 e desktop), 3 idiomas | quadro, calendário, cartão, token, landing |
| `claude` | uma vez, com o Claude Desktop ou Claude Code do dono (ou o meu `claude mcp add`, se houver CLI) | o teste principal de verdade |

O script nunca imprime chave, token pessoal nem cookie de sessão.

## 2. Teste principal (P0): "Claude, monta minha semana de vídeos"

1. Cadastro em pt-BR, confirmação no Mailpit (`http://127.0.0.1:54324/`), login.
2. Página de token: gerar token, **copiar uma única vez** (depois só aparece o prefixo/final).
3. Instalar o conector conforme as instruções da própria tela (Claude Code: `claude mcp add ...`; Claude Desktop: JSON de configuração). Seguir o texto **como está escrito**; qualquer passo que não funciona é bug de documentação.
4. Pedir ao Claude: "monta minha semana de vídeos" (7 cartões, redes variadas).
5. Esperado: o Claude chama a ferramenta de criar vários; os 7 cartões aparecem no **quadro** (coluna "ideia") e no **calendário** (semana e mês, no dia certo), sem recarregar ou com no máximo um refresh; título, rede, data, gancho, roteiro, legenda e notas preenchidos.
6. Pedir "move o cartão X para gravação" e "passa o Y para sexta": quadro e calendário refletem.
7. Repetir em en e es (a interface; o Claude responde no idioma dele).

## 3. Casos

### 3.1 Segurança (P0, não corta)

| ID | Caso | Esperado |
|---|---|---|
| S01 | Usuário B lista/lê/edita/apaga cartão do usuário A (via UI, API com a sessão de B e SQL com `set role authenticated` + `request.jwt.claims`) | 0 linhas / 404; nada alterado |
| S02 | Token de B tentando mexer em cartão de A pelo MCP (id válido de A) | erro "não encontrado"; nada vaza |
| S03 | `anon` (sem login e sem token) em cartões e tokens | 0 linhas / 401 |
| S04 | Token revogado (`revoke_api_token`) | próxima chamada MCP e API: 401 `invalid_token` com mensagem clara ao Claude; **vale na hora**, sem cache |
| S05 | Token em texto puro no banco | não existe: só `sha256` em `token_hash` + prefixo; `token_hash` ilegível por `authenticated`/`anon`; o navegador lê só `id, name, prefix, created_at, last_used_at, revoked_at`; token em claro só na resposta de `create_api_token` |
| S06 | Token no log do MCP, do Next, do navegador (console/rede), no HTML, em `localStorage`/cookie | em nenhum lugar, nem em erro de validação; o token só aparece uma vez na tela de criação |
| S07 | Token inválido, vazio, truncado, com espaço, 10 KB, formato fora de `^dino_[0-9a-f]{64}$`, revogado, de usuário apagado | 401 `invalid_token` igual para todos; formato inválido nem chega ao banco |
| S07b | Cookie de sessão válido em `/api/mcp/*` sem `Authorization` | 401 (o cookie nunca autentica estas rotas); sem `Access-Control-*`; `Cache-Control: no-store` |
| S08 | Usuário A revoga o token de B (id do token alheio) | negado; token de B continua válido |
| S09 | Chave desconhecida no corpo (`user_id`, `id`, `created_at`, `source`) via API/MCP; navegador gravando `source='mcp'` ou `user_id` alheio | recusado (`invalid_card`); `source` do navegador é sempre `web`, do MCP sempre `mcp`; cartão sempre do dono |
| S10 | Conteúdo hostil nos campos (`<script>`, `<img onerror>`, markdown/links, emoji, NUL) e acima do limite (title 200, hook 500, script 20000, caption 5000, notes 10000) | texto puro no quadro, calendário e cartão (sem XSS); acima do limite: 400 `invalid_card` com `field`; corpo > 1 MB recusado; JSON inválido 400; `{id}` não UUID 404 |
| S11 | Lote com 1, 7, 50, 51 e 1 item inválido entre 7 | 51 e inválido: nada criado (tudo ou nada); 300 cartões/hora e teto de 2000 por usuário: 429 (`rate_limited`/`card_limit_reached`); 11º token ativo recusado |
| S12 | `sb_secret`/`service_role`/`SUPABASE_SECRET_KEY` em `.next/static`, HTML, logs do Next; e no ambiente do processo MCP (só `DINO_TOKEN` e `DINO_API_URL`, nenhuma chave Supabase) | ausente; grep de segredos no bundle do studio limpo |
| S13 | Token de um usuário apagado | 401 |
| S14 | Muitas tentativas com token errado | não derruba o app; o plano não fixa limite para isso (INFO) |
| S15 | Erro interno do banco (`unavailable`, 503) | corpo sem a mensagem do banco; sem token em lugar nenhum |

### 3.2 Contrato do MCP (P0)

| ID | Caso | Esperado |
|---|---|---|
| M01 | `tools/list` | exatamente `list_cards`, `create_card`, `create_cards`, `update_card`, `move_card`; descrições em inglês com valores aceitos, formato de data, limite 50 e "escreva no idioma do usuário"; `inputSchema` válido |
| M02 | `create_card` com todos os campos e só com o mínimo (`title` + `platform`) | cartão criado; `status` padrão `idea`; `scheduled_date` opcional; `source='mcp'` |
| M03 | `create_cards` (semana inteira, 7, uma data por cartão) | 7 cartões, resposta lista os ids |
| M04 | Atualizar parcial (só o roteiro) | só o roteiro muda; resto igual |
| M05 | `move_card` só status, só data, nenhum dos dois (erro); `update_card` com `scheduled_date: null` (sai do calendário); status inválido; data inválida (`2026-02-31`, `31/02`, texto) | erro de validação legível (`invalid_card` + `field`) que o Claude consegue corrigir |
| M06 | `platform` fora de `tiktok|youtube|instagram|x` (inclui `TikTok` maiúsculo, `twitter`) | recusada com os valores aceitos |
| M07 | `list_cards` com `platform`, `status`, `from`/`to`, `limit` 1 a 200 (0, 201 e texto recusados); lista vazia | filtros corretos; resposta inclui `today` |
| M08 | Fuso: `scheduled_date` "2026-12-18" (sexta) criado pelo MCP aparece na sexta no calendário (semana começa na segunda), no mês e no cartão; `today` bate com a data local do Mac | dia certo; nunca um dia antes (`new Date("YYYY-MM-DD")`); testar também à noite (após 21h BRT) |
| M09 | Sem `DINO_TOKEN`; `DINO_API_URL` http não-loopback; redirect (`redirect: "error"`); API fora do ar | falha clara, sem stack trace, sem o token, nada em stdout além de JSON-RPC; token mascarado em stderr |
| M10 | Protocolo: `initialize`, `ping`, método desconhecido, JSON malformado, stdout só com JSON-RPC (nada de `console.log` solto que quebra o stdio) | respostas de erro corretas; o servidor não cai |

### 3.3 Interface (P0 e P1)

| ID | Pri | Caso | Esperado |
|---|---|---|---|
| U01 | P0 | Login e cadastro, confirmação por e-mail, erro de senha errada, e-mail repetido | reaproveitam o que existe; textos nos 3 idiomas |
| U02 | P0 | Cartão novo pela interface (todos os campos) | aparece no quadro e no calendário |
| U03 | P0 | Quadro: arrastar entre as 5 colunas (`idea`, `script`, `recording`, `editing`, `published`) | `status` e `position` persistem após recarregar; otimista com rollback se falhar (simular com Supabase parado só se autorizado, senão token/sessão expirada); soltar fora ou na mesma coluna não quebra |
| U04 | P0 | Calendário semanal e mensal: cartões no dia certo, vários no mesmo dia, mudar de data pelo cartão | consistente com o quadro |
| U05 | P0 | Filtro por rede (`?platform=tiktok,youtube`), quadro e calendário | só as redes escolhidas; URL compartilha o filtro; limpar volta a todas |
| U06 | P0 | Cartão criado pelo MCP com a tela aberta (quadro e calendário) | aparece em até 5 s por polling (4 s com aba visível) e ao voltar o foco; toast "O Claude criou N cartões" conta só `source='mcp'`; sem duplicar; aba oculta não faz polling |
| U07 | P0 | `/connect`: gerar token, copiar, recarregar (token some), listar (nome, prefixo, datas), revogar; comandos prontos com caminho absoluto do `node` e de `apps/mcp/dist/dino-mcp.mjs`; aviso de que o token fica no arquivo de config | segue S04/S06; `data-no-draft`; token fora de URL/storage/rascunho de troca de idioma; comandos funcionam (conferir contra `claude mcp add --help`) |
| U08 | P0 | Landing `/{en|es|pt}` e `/` (deslogado); `/dashboard` redireciona para `/board`; `/board`, `/calendar`, `/connect` deslogado vão ao login | "Sua IA planeja. O Dino organiza." nos 3 idiomas, CTA para `/signup`; sem promessa falsa (publicar nas redes, ChatGPT/Gemini só como "em breve") |
| U09 | P0 | Os 3 idiomas (en, es, pt-BR) em todas as telas novas: sem chave crua (`board.title`), sem texto em inglês no es/pt, sem estouro de layout | OK; alemão-style de palavras longas não quebra coluna |
| U10 | P1 | Responsivo 375 e 768: quadro com rolagem horizontal, calendário legível, cartão aberto usável | sem corte nem sobreposição |
| U11 | P1 | Arrastar com teclado/leitor (acessibilidade mínima), foco visível, contraste do mascote/tema | alternativa ao arrastar existe (menu "mover para") |
| U12 | P1 | Cartão aberto (`?card=<id>`, Sheet): salvar, cancelar, fechar com alterações, apagar com confirmação; id inexistente ou de outro usuário na URL | sem perda silenciosa; cartão alheio mostra "não encontrado", nunca dados |
| U13 | P1 | Estados: quadro vazio, carregando, erro de rede | mensagem útil, não tela em branco |
| U14 | P2 | Troca de idioma com cartão aberto | texto do cartão (dado do usuário) não muda; só a interface |
| U15 | P2 | Dois navegadores, mesmo usuário: mover num, ver no outro | atualiza em até 5 s |

### 3.4 Banco (P0)

| ID | Caso | Esperado |
|---|---|---|
| D01 | RLS ligada em `content_cards` e `api_tokens`; políticas por `auth.uid()`; `anon` sem acesso (as funções `mcp_*` são `security definer` e validam o hash) | confere no `pg_policies` e no pgTAP |
| D02 | Grants por coluna (sem `ALL` para `anon`; sem `UPDATE` de `user_id`/`source`; `api_tokens` sem `INSERT`/`UPDATE` direto); `EXECUTE` de `mcp_*` só para `anon`/`authenticated`, de `create_api_token`/`revoke_api_token` só `authenticated` | confere em `information_schema` e `has_function_privilege` |
| D03 | Constraints: `platform`/`status`/`source` por `check`, limites por campo, `user_id` obrigatório com `on delete cascade`; teto de 2000 cartões; 10 tokens ativos | inserção inválida falha no banco, não só na API |
| D04 | `migration up` em banco com dados existentes (usuários do scanner) sem quebrar; nenhuma tabela/dado do scanner alterado ou apagado | tabelas do scanner idênticas antes/depois (migration `20261216000100_creators_cards_tokens.sql`, só aditiva) |
| D05 | Apagar usuário: cartões e tokens dele somem; os dos outros ficam | cascade correto |

## 4. Gate de merge e regressão mínima

Gate do plano (§7.6): `pnpm check`, `pnpm format:check`, `pnpm build`, `pnpm db:test` e o grep de segredos (`sb_secret`, `service_role`, `dino_` + 64 hex) em `apps/studio/.next/static`. O scanner (`apps/web`, worker, infra) está congelado: conferir `git diff main...` sem alterações nele e que as tabelas dele não mudaram. Rodar também `pnpm dev:web` uma vez se sobrar tempo (login e `/dashboard` do scanner) e a suíte do i18n do studio (cookie, redirecionamentos `/en|/es|/pt`).

## 5. O que entra no relatório

Status por ID (OK, falha, bloqueado, INFO), bugs com passos, esperado x observado e evidência, separando "app falhou" de "não consegui testar". Dados de teste apagados e conferidos (0 linhas `qa.criadores.%`), servidores parados.

## 6. Cronograma e corte

Review das branches: db e api 02h30, mcp 03h00, ui 04h30. Integração 05h00. **Minha execução 05h00 às 06h15**, correções 06h15 às 06h45, congelamento 06h45. Antes disso, escrevo o script e2e (API + MCP) e rodo contra `feat/creators-db` e `feat/creators-api` quando estiverem aplicados. Se faltar tempo, corto P2, depois P1; P0 e segurança ficam. Cortes do plano que não reprovam a demo: arrastar no calendário, testar conexão, contador da legenda, selo "via Claude", mês no mobile, visão de semana.

## 7. Observações a conferir (INFO, não bloqueiam)

- `today` é a data local do servidor (não do usuário): conferir à noite no BRT.
- A allowlist do beta continua ligada: o e-mail do dono tem que estar em `beta_allowlist` (Fernando combina por SQL). Meus usuários de teste entram pela API admin do GoTrue, sem mexer na allowlist com e-mail real.
- Realtime desligado: o "sem recarregar" é polling de 4 s; o critério é até 5 s.
