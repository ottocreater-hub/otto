# i18n: roteiro de validação da QA (en · es · pt-BR)

**Autora:** Beatriz (QA), 15/12/2026. **Base:** `docs/planos/i18n.md` (§5 testes, §6 QA, §8 decisões), textos em `docs/design/textos/i18n/` (Marina).
**Quando roda:** quando o Pedro mandar `feat/i18n` para review (estimativa do plano: 28 e 29/12). Antes disso, o script já foi conferido contra a main (sem i18n): o harness roda inteiro, e os casos de i18n falham como esperado.
**Sem push, sem `db:reset`; usuários de teste só `@example.test` com prefixo `qa.i18n.`.**

## 1. Como rodar

Tudo na raiz do worktree que tem a i18n, com o Supabase local no ar e a Júlia (`feat/i18n-db`) aplicada com `migration up`.

| Camada | Comando | O que cobre |
|---|---|---|
| `http` | `PHASE=http COUNTRY=on WEB_URL=http://127.0.0.1:3200 node apps/web/tests/e2e/i18n.e2e.mjs` (web iniciada com `DINO_TRUSTED_COUNTRY_HEADER=x-test-country`) | detecção, cookies, cabeçalhos, prefixos, SEO, segurança |
| `http` sem país | `PHASE=http COUNTRY=off ...` (web **sem** a env) | país ignorado quando a env não existe |
| `http` em produção | repetir `COUNTRY=on` com `PROD=1`, usando `pnpm --filter web build` e `next start -p 3200` | `Cache-Control: private, no-store` (o `next dev` troca o cabeçalho por `no-store, must-revalidate`) |
| `db` | `PHASE=db node apps/web/tests/e2e/i18n.e2e.mjs` | colunas, checks, grants, sweep, paridade de chaves e com `@dino/shared` |
| `app` | `PHASE=app WEB_URL=http://127.0.0.1:3200 node apps/web/tests/e2e/i18n.e2e.mjs` | telas logadas x 3 idiomas, erros por código, texto do banco nunca na tela, `authorization_locale`, `scans.locale` |
| `clean` | `PHASE=clean node ...` | apaga só `qa.i18n.%` |
| navegador | grupo M (§4) | layout, mobile, seletor com JS, persistência depois de logout/login, fontes |

A web roda uma por pasta de projeto, na porta 3200, em `127.0.0.1` (não `localhost`, para não pegar cookie de outra sessão). O script nunca imprime chave, token nem cookie de sessão.
Linhas `INFO` são observações onde o plano não fixa o comportamento (ex.: cookie com o valor `pt`, país em minúsculas); entram no relatório como pergunta, não como falha.

## 2. Casos automáticos (`i18n.e2e.mjs`)

### 2.1 Detecção (`I18N-D`), com `curl`/HTTP em `/`

Ordem do plano (I-7): cookie válido > país (só com a env) > `Accept-Language` > `en`. Esperado: 307.

| IDs | Caso |
|---|---|
| D01–D10 | sem nada → en; `pt-BR`, `pt-PT` → pt; `es-419`, `es-ES` → es; q-values (`es;q=0.5,en;q=0.9` → en); primeiro idioma não suportado e segundo sim; só não suportados → en; lixo e `*` → en |
| D11–D13 | cookie vence `Accept-Language` |
| D20–D29 | país BR, PT → pt; MX, AR, CO, ES, CL → es; US, DE, XX → en |
| D30–D33 | país inválido (`BRA`, `<script>`, vazio, 10 KB) é ignorado e cai no `Accept-Language` |
| D34 (INFO) | país em minúsculas (`br`): o plano exige `^[A-Z]{2}$` |
| D40–D44 | prioridade: país vence `Accept-Language`; cookie vence país; cookie inválido cai no país |
| D50–D51 | web **sem** a env: o cabeçalho de país é ignorado |
| D601–D617 | cookie inválido (`xx`, `PT`, `pt_BR`, vazio, `<script>`, URL-encoded, `__proto__`, `constructor`, 4 KB, `%00`, `../`): cai no próximo passo e **nunca** é refletido em corpo, `Set-Cookie` ou `Location` |
| D80–D81 (INFO) | cookie com o segmento `pt` (o valor válido é `pt-BR`); dois cookies na mesma requisição |
| D90–D94 | `Accept-Language` de 10 KB, 900 entradas, lixo com backtracking: responde em menos de 1,5 s, sem 500; limite de 10 entradas (a 11ª não vale, a 10ª vale) |

### 2.2 Cache e cabeçalhos (`I18N-C`)

| IDs | Caso |
|---|---|
| C01–C05 | `/` é 307, `no-store`, nunca `public`/`s-maxage`; `Vary` com `Cookie` e `Accept-Language` (e o cabeçalho de país quando a env existe; sem env, não cita) |
| C10–C14 | `/login`, `/signup`, `/forgot-password`, `/reset-password`, com e sem cookie: `no-store`, nunca `public`/`s-maxage` (com `PROD=1`, também `private`) |
| C20–C21 | `/dashboard` sem sessão → `/login?next=%2Fdashboard`, sem cache público |
| C30–C32 | `/en`, `/es`, `/pt` respondem 200 (os cabeçalhos ficam em INFO: página estática, sem `Vary` de cookie) |

### 2.3 Páginas com prefixo, SEO e rotas

| IDs | Caso |
|---|---|
| P10–P3b | `/en`, `/es`, `/pt`: 200; `html lang` `en`/`es`/`pt-BR`; `<title>`, H1, "como funciona", FAQ, rodapé no idioma; **frase do mascaramento fiel** (campos de senha, e-mail e cartão) nas duas aparições (evidência e FAQ); âncoras `#how-it-works #checks #evidence #honesty #faq` iguais; sem sobra de inglês em es/pt; seletor com links simples para os outros dois; nomes English/Español/Português; sem bandeira |
| S10–S39 | `hreflang` en, es, pt-BR e x-default (`/en`, `/es`, `/pt`, `/`), nenhum `pt` solto; canonical = própria URL; `og:locale` `en_US`/`es_ES`/`pt_BR` e `og:locale:alternate` com os outros; `og:image` responde 200 `image/png` e é a do idioma (`og-1200x630.png`, `-es`, `-pt`); `og:image:alt` e `description` no idioma |
| S40–S42 | sitemap (só se existir): lista `/en /es /pt`, sem rotas logadas, com alternates |
| R01–R08 | `/xx` → 404; `/pt-BR`, `/PT`, `/fr`, `/en/en`, `/pt/pt/waitlist` não viram página nem 500 |
| R13–R16 | `/pt/signup` e `/es/signup` → 308 para `/signup` com cookie gravado; `/signup` abre no idioma; âncora `#faq` existe em `/pt` e `/es` (links do e-mail de aprovação) |
| R20–R27 | `/es/dashboard`, `/pt/dashboard` sem sessão → 308 `/dashboard` com cookie `dino_locale` (Path=/, SameSite=Lax, 1 ano; `Secure` só em produção, INFO) → `/login?next=%2Fdashboard` |
| R30–R31 | `/pt/dashboard?next=//evil.example` não vai para fora; query preservada em `/pt/projects/new?x=1` (INFO) |
| R40–R43 | `/waitlist` antigo → 308 para `/{idioma negociado}/waitlist` (cookie vence); o 308 não vai para cache compartilhado |
| R50–R53 | **prefixo nunca é trocado à força** (`/pt` com cookie en, `Accept-Language` en e país US continua pt; idem es, en e `/pt/waitlist`) |

### 2.4 Lista de espera e telas de auth (`I18N-W…`, `I18N-A…`)

`/{seg}/waitlist` nos 3 idiomas: `<title>`, descrição, nota de privacidade, honeypot presente, sem inglês. `/login`, `/signup`, `/forgot-password`, `/reset-password` com cookie de cada idioma: `html lang`, sem sobra de inglês, seletor visível com os 3 nomes.

### 2.5 Segurança (`I18N-X`)

| IDs | Caso |
|---|---|
| X0x | cookie `<script>alert(1)</script>` (puro e URL-encoded) e `"><img onerror>` em `/login`, `/en`, `/waitlist`: sem 500, nada refletido |
| X1x | `?lang=`, `?locale=`, `?hl=` na URL não mudam o idioma |
| X2x, X30 | `/api/projects`, `/api/scans`, `/api/scans/{id}`, `/auth/callback`: resposta idêntica com e sem idioma, sem cookie novo; `POST /api/scans` sem sessão devolve JSON com código estável (`unauthenticated`), sem frase traduzida |
| X40–X5x | seletor das telas de auth (Server Action): grava `dino_locale` válido; campos extras `next`, `returnTo`, `redirect`, `url` com `https://evil.example` nunca geram redirect para fora; valor inválido (`xx`, `PT`, `<script>`, vazio, injeção de `Set-Cookie` com CRLF) nunca vira cookie. Se o seletor não for um formulário achável no HTML, fica como INFO e o caso passa para o grupo M |

### 2.6 Banco (`I18N-B`, fase `db`)

| IDs | Caso |
|---|---|
| B01–B04 | `scans.locale` (text, not null, default `en`); `projects.authorization_locale`; `waitlist.locale` opcional |
| B10–B20 | `authorization_locale` aceita `en`, `es`, `pt-BR` e recusa `pt`, `PT-BR`, `fr`, vazio, `<script>`, `en␠`, `pt_BR`; nulo em INFO |
| B30–B36 | `scans.locale` idem, nulo recusado, default `en` |
| B40–B42 | `authenticated` não dá UPDATE em `scans.locale`; grants da coluna |
| B50–B51 | `sweep_stale_scans` grava `worker_lost` com **"Dino's test stopped unexpectedly before it could finish."**; sem a palavra "worker" |
| B60–B63 | `@dino/shared` com o texto novo; migration do sweep com o mesmo texto; `en.json errors.scan.*` = `SCAN_ERROR_MESSAGES` |
| B7, B8, B9 | `es.json` e `pt-BR.json` com as mesmas chaves do `en.json`; valores idênticos ao inglês (INFO, conferir se são marcas); contagem de argumentos `{x}` |

Já executado contra a main local (migration da Júlia aplicada no banco local): B01–B51 passam (22 de 24); B60 e B61 só passam na `feat/i18n`.

### 2.7 Telas logadas (`I18N-E…`, `I18N-S…`, `I18N-P…`, fase `app`)

Prefixos: E = en, S = es, P = pt-BR. Seed com usuário `qa.i18n.app.*`, um projeto, um scan por `error_code`, um scan concluído e 14 scans concluídos por motivo inconclusivo. **Todo texto de banco vem envenenado** (`RAWDB-…-NEVER-ON-SCREEN` em `error_message`, `observed`, `expected`, `name` e `checks_skipped[].reason`).

| Caso | Esperado |
|---|---|
| dashboard, novo projeto, projeto, 404 do app, cancelado, relatório | `html lang` do idioma, `no-store`, sem sobra de inglês em es/pt, **nenhum `RAWDB-` no HTML** |
| falha por código (`target_blocked`, `invalid_target`, `timeout`, `worker_lost`, `internal_error`, código nulo) | título, motivo, frase de apoio e rodapé nos 3 idiomas, com os textos da Marina (`erros-de-scan.md`); texto do banco ausente; nulo cai em `internal_error` |
| `target_blocked` e `invalid_target` | **sem** "Try again"/"Tentar de novo"/"Intentar de nuevo"; com "Back to project"; apoio **não** diz que o problema foi do Dino |
| `timeout`, `worker_lost`, `internal_error` | mantêm "Try again" e "Back to project"; apoio "This is on our side…" |
| 14 inconclusivos (DNS, recusa, reset, timeout, TLS, navegação, redirects, resposta vazia, **bloqueado por política**, túnel, log de negação incompleto, página caiu, limite de requisições, falha genérica) | 200, sem texto do banco, sem inglês solto, status "não deu para testar" (não "falhou") |
| relatório com 3 redirecionamentos e HTTP 500 | plural e texto montados da evidência, nunca de `observed` |
| "não testado" | `checks_skipped[].reason` do banco não aparece |
| duração 134 s | `2m 14s` (en), `2 min 14 s` (es, pt) |
| data do relatório | INFO: `Dec 15` / `15 dic.` / `15 de dez.` |
| `/projects/new` | rótulo da autorização nos 3 idiomas; nota "Tradução de cortesia… vale a versão em inglês" e "Ver en inglés"/"Ver em inglês" em es/pt (opção A, §8 do plano); sem nota no en |
| `POST /api/projects` com cookie `es`, `pt-BR`, `en` | `projects.authorization_locale` = o idioma; cookie inválido nunca grava o valor do cookie |
| `POST /api/scans` com cookie `es` | `scans.locale` = `es` |

## 3. Casos que dependem de entregas de terceiros

| Dependência | Quem | Efeito no roteiro |
|---|---|---|
| `feat/i18n` (proxy, seletor, mensagens) | Pedro | todas as fases `http` e `app` |
| migration das colunas e do texto novo de `worker_lost` | Júlia (`feat/i18n-db`, já aplicada no banco local) | fase `db` |
| `joinWaitlist` devolve código | Júlia/Pedro | grupo M (M-12) e unit tests |
| og-images por idioma em `docs/design/mascote/og/` (`og-1200x630.png`, `-es`, `-pt`, prontas) | Marina/Pedro | S17/S27/S37 só passam se o Pedro copiar as três PNGs para `public/` e apontar o `og:image`. Até lá, `og:image` igual nos três é **pendência**, não bug |
| cabeçalho de país da plataforma (`cf-ipcountry`, `x-vercel-ip-country`…) em `DINO_TRUSTED_COUNTRY_HEADER` | deploy | itens do checklist de deploy; local usa `x-test-country` |
| decisão do advogado sobre a tradução do texto de autorização | dono/advogado | a opção A vale no beta; B (três versões) muda o roteiro |
| e-mails do Supabase Auth e de aprovação continuam em inglês | decisão I-9 | fora do escopo; confirmar que **nenhuma** tela promete e-mail em outro idioma |

## 4. Casos manuais no navegador (grupo M)

Rodar em 3 idiomas × 3 larguras (375, 768, 1440 px). Em `http://127.0.0.1:3200`, com perfil limpo. Capturar tela só de quem falhar.

| ID | Caso | Esperado |
|---|---|---|
| M-01 | Seletor da landing (desktop): botão `EN/ES/PT` com ícone, menu com 3 nomes (`English`, `Español`, `Português`), `check` na atual, sem bandeira | troca navega para `/{idioma}` na mesma âncora |
| M-02 | Seletor no menu mobile (Sheet): linha "Language/Idioma" com `EN ES PT` | toca e a página troca |
| M-03 | Seletor no rodapé da landing e de `/waitlist` ("English ▾") | idem |
| M-04 | Seletor abaixo do card em `/login`, `/signup`, `/forgot-password`, `/reset-password` | trocar **não perde** o que foi digitado, não muda de página, não aparece pop-up de "detectamos que você está no Brasil" |
| M-05 | Seletor no menu do usuário e em Configurações (se existir), nas telas do app | idem |
| M-06 | Persistência: trocar para `pt` em `/login`, entrar, navegar por dashboard → projeto → scan, sair, entrar de novo | continua em pt (cookie) |
| M-07 | Prefixo nunca forçado: abrir `/pt` já com cookie `en` | fica em pt, sem redirect |
| M-08 | `aria-label` do seletor ("Language"/"Idioma") e `lang` em cada opção | leitor de tela lê certo (inspecionar o HTML) |
| M-09 | Layout: **H1 do herói** em es e pt a 1440 e a 375 px (até 3 linhas), botão da pílula "Entrar na lista de espera"/"Únete a la lista de espera", nav a 768 px (item mais longo "Comprobaciones"), contadores e badges de gravidade e status a 375 px, cards da landing e o FAQ | nada passa da largura, nada cortado, nada sobreposto. Verificação: `document.documentElement.scrollWidth <= innerWidth` e nenhum elemento com `getBoundingClientRect().right > innerWidth` |
| M-10 | Telas do app com texto longo em es e pt: dashboard, novo projeto (autorização + popover/Sheet "Más información"/"Saiba mais"), progresso, relatório (cabeçalho, contadores, abas de evidência), falha, cancelado, 404 | idem M-09 |
| M-11 | Fontes: á é í ó ú ñ ã õ ç ¿ ¡ « » “ ” renderizam na fonte do site (não em fallback) | sem quadrados nem troca de fonte |
| M-12 | `/waitlist`: enviar um e-mail `qa.i18n.m12@example.test` em cada idioma; erro de campo vazio e inválido; limite de tentativas | a frase vem da página no idioma, sempre a mesma resposta; a action devolve **código**, não texto (ver no Network a resposta da Server Action) |
| M-13 | "Ver en inglés"/"Ver em inglês" no popover (desktop) e no Sheet (mobile) | troca o conteúdo no lugar, não apaga o formulário nem sai da página |
| M-14 | Relatório, progresso e falha de um scan real pelo lab (se o lab estiver disponível): `target_blocked`, `invalid_target`, `timeout`, `internal_error` e um inconclusivo (DNS, recusa, bloqueado por política) | mesmos textos do §2.7, em desktop e mobile; nada de texto cru |
| M-15 | `view-source` de `/en`, `/es`, `/pt`: `html lang`, `hreflang`, canonical, `og:*` | igual ao §2.3, conferido a olho |
| M-16 | Compartilhar: colar `/es` e `/pt` em um validador local de OG (ou abrir a imagem de `og:image`) | imagem do idioma |
| M-17 | Mensagem do sweep: scan "running" parado com lease vencido e 3 tentativas, depois `select public.sweep_stale_scans()` | a tela mostra o texto em es/pt (não o do banco em inglês) |

## 5. Critérios de aceite do relatório

Reporto no formato do Fernando (Status/Result/Evidence) com a lista de IDs que falharam, o esperado × observado e a evidência (saída do script, captura só dos que falharam). Bloqueiam o merge: qualquer cookie ou cabeçalho refletido cru, open redirect, `public`/`s-maxage` em rota de cookie, texto cru do banco na tela, "Try again" em `target_blocked`/`invalid_target`, frase do mascaramento infiel, prefixo trocado à força, 500 em qualquer caso de §2.1, `scans.locale`/`authorization_locale` aceitando valor fora de `en`/`es`/`pt-BR`. Não bloqueiam (viram pendência): og:image igual até a Marina/Pedro ligarem as três PNGs, nota de cortesia aguardando o advogado, e-mails do Supabase em inglês.

## 6. Limites desta validação

- O script não mede layout nem o que depende de JavaScript: é o grupo M.
- O limite de tentativas da lista de espera é em memória de um processo (item do checklist de deploy); reinicie a web entre rodadas.
- O lab de scans precisa estar disponível para M-14; sem ele, o §2.7 cobre as mesmas telas com dados semeados.
