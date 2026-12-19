# @dino/worker

Worker do Dino: o **browser-server** (Chromium isolado) e o **orchestrator** (fila de scans + teste `initial_load`).

## browser-server (`src/browser-server/`)

Processo que roda **dentro do container `browser`** e expõe o Chromium por WebSocket só para o orchestrator.

| Peça                | O que faz                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------ |
| `config.ts`         | Lê o ambiente e **recusa subir** com valor perigoso. Erros citam só o nome da variável, nunca o valor. |
| `launch-options.ts` | Monta as opções do `chromium.launchServer` e confere que nada proibido entrou.                         |
| `main.ts`           | Sobe o servidor, loga só host e porta (o endpoint tem o segredo) e encerra limpo em SIGTERM.           |

### Variáveis

| Variável               | Obrigatória | Regra                                                                                                                                         |
| ---------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `BROWSER_BIND_HOST`    | sim         | IP do container na rede `control`. Recusa `0.0.0.0`, `::`, loopback, multicast, hostname e IP ofuscado. Precisa existir numa interface local. |
| `BROWSER_CONTROL_CIDR` | não         | Se definida, o bind precisa estar dentro dela.                                                                                                |
| `BROWSER_SERVER_PORT`  | sim         | 1024 a 65535.                                                                                                                                 |
| `BROWSER_WS_PATH`      | sim         | Segredo: 32 bytes aleatórios ou mais (43+ caracteres base64url ou hex). Só browser e orchestrator o conhecem.                                 |
| `EGRESS_PROXY_URL`     | sim         | `http://<IP>:<porta>` (IP literal: o browser não faz DNS), sem credenciais, nunca loopback.                                                   |

O processo também recusa subir se o ambiente tiver qualquer variável com `KEY`, `SECRET`, `TOKEN`, `PASSWORD`, `SUPABASE` ou `CREDENTIAL` no nome.

### O que o Chromium recebe

- `proxy: { server: EGRESS_PROXY_URL, bypass: '<-loopback>' }`: tudo passa pelo egress-proxy, inclusive `127.0.0.1`, `localhost` e `[::1]` (o proxy os nega). Sem o `<-loopback>`, uma página alcançaria o próprio browser-server.
- `chromiumSandbox: true`: **nunca** `--no-sandbox` (o código e o teste de integração verificam).
- `--force-webrtc-ip-handling-policy=disable_non_proxied_udp`: WebRTC não manda UDP direto.
- `allowedHosts: ['<ip>:<porta>']`: o cabeçalho `Host` precisa ser o do bind.

### Container

`Dockerfile.browser` parte da imagem oficial `mcr.microsoft.com/playwright:v<versão>-noble`, com a **mesma versão** do pacote `playwright` travado em `package.json` (um teste confere Dockerfile, compose e lockfile). O bundle vem de `pnpm --filter @dino/worker build:browser`.

O endurecimento está em `infra/docker-compose.yml` (e igual no laboratório): `pwuser`, `read_only`, `tmpfs`, `cap_drop: [ALL]`, `no-new-privileges`, seccomp do Playwright (`seccomp/README.md`), `pids_limit`, `mem_limit 2g`, `cpus 1.5`, `shm_size 1gb`, `init`, sem `ports`, sem volumes, só as redes internas `control` e `sandbox`.

### Testes

- `pnpm --filter @dino/worker test`: unitários (configuração, opções, perfil seccomp).
- `pnpm lab:up && pnpm lab:smoke`: aceite contra o laboratório real (Chromium de verdade). Com `DINO_TEST_ONLINE=1`, também abre `example.com` pelo proxy.

## orchestrator (`src/orchestrator/`)

Processo Node que pega scans da fila do Supabase, abre **uma página** no browser isolado (só pelo egress-proxy) e grava o resultado do teste `initial_load`. É o **único** componente com `SUPABASE_SECRET_KEY` (service_role); o browser e o proxy não a recebem.

| Peça                       | O que faz                                                                                                                                   |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `config.ts`                | Lê o ambiente e recusa subir com valor perigoso (ex.: `ANTHROPIC_API_KEY` presente, `ORCHESTRATOR_TEST_ALLOW_IPS` fora de `DINO_ENV=test`). |
| `validate-target.ts`       | L2 da proteção SSRF: revalida URL e DNS antes de abrir o browser (`target_blocked` / `invalid_target`). O proxy (L3) continua mandando.     |
| `queue.ts`, `db.ts`        | `claim_next_scan`, lease, `extend_scan_lease`, varredor `sweep_stale_scans`; grava só com `id` **e** `locked_by`.                           |
| `collect.ts`               | Coleta console, erros de página, requisições que falharam e respostas 4xx/5xx; tudo sanitizado e com limites.                               |
| `denials.ts`, `outcome.ts` | Lê `denials.jsonl` (e `.1`) na janela do scan e decide `passed` / `failed` / `inconclusive`.                                                |
| `run-scan.ts`              | Um scan de ponta a ponta: validar, navegar, screenshot, evidência, finalizar. Cancelamento e teto de duração em todo passo.                 |

O orchestrator **nunca** faz `fetch` ao alvo (o lint proíbe `fetch`/`http`/`undici` nessa pasta); só o Chromium, via proxy, toca o site.

### Variáveis

| Variável                      | Padrão                         | Observação                                                         |
| ----------------------------- | ------------------------------ | ------------------------------------------------------------------ |
| `SUPABASE_URL`                | (obrigatória)                  | Mesma URL do banco.                                                |
| `SUPABASE_SECRET_KEY`         | (obrigatória)                  | Segredo. Nunca em log, prompt ou chat.                             |
| `BROWSER_WS_ENDPOINT`         | (obrigatória)                  | `ws://<IP>:<porta>/<BROWSER_WS_PATH>`; o caminho é segredo.        |
| `WORKER_ID`                   | (obrigatória)                  | Identifica quem segura o lease.                                    |
| `SCAN_LEASE_SECONDS`          | 90 (10 a 900)                  | Se o worker morre, o scan volta para a fila depois disso.          |
| `SCAN_MAX_DURATION_MS`        | 120000                         | Teto do scan; estourar vira `timeout`.                             |
| `NAV_TIMEOUT_MS`              | 30000                          | Precisa ser menor que o teto do scan.                              |
| `MAX_REQUESTS_PER_SCAN`       | 300                            | Limite de requisições observadas.                                  |
| `EGRESS_DENIAL_LOG_PATH`      | `/egress-events/denials.jsonl` | Volume somente leitura vindo do egress-proxy.                      |
| `ORCHESTRATOR_TEST_ALLOW_IPS` | vazia                          | Só com `DINO_ENV=test` (laboratório). Nunca libera faixa proibida. |

### Códigos de erro e evidência

- `scans.error_code` / `error_message`: só os códigos estáveis `target_blocked`, `invalid_target`, `timeout`, `worker_lost`, `internal_error`, com texto fixo (`codes.ts`). Exceção bruta **nunca** vai para o banco.
- Problema do alvo (TLS, DNS, timeout de navegação, recusa do proxy) não derruba o scan: o teste vira `inconclusive` com um motivo. "Dino não conseguiu testar" nunca vira "o app falhou".
- Sem a linha em `denials.jsonl`, nada é `blocked_by_policy`. Se o registro foi rotacionado e perdeu o início da janela do scan, o resultado é `inconclusive` (`denial_log_incomplete`).
- O contrato da evidência está em `packages/shared/src/evidence.ts` (`@dino/shared/evidence`); o front pode usar os mesmos schemas.

### Container e laboratório

`Dockerfile.orchestrator` (`pnpm infra:build` gera `dist/orchestrator.mjs`): usuário `node`, `read_only`, `cap_drop: [ALL]`, `no-new-privileges`, redes `control` + `egress`, `/egress-events` somente leitura.

No laboratório o orchestrator fica atrás de **perfis do compose** (`orchestrator`, `orchestrator-2`) e **não** sobe com `pnpm lab:up`: ele pegaria qualquer scan na fila do Supabase local compartilhado. O teste `tests/orchestrator.integration.test.ts` o sobe, recusa rodar se houver scan pendente de outra pessoa e remove tudo no fim. `pnpm lab:up` (via `infra/lab-env.mjs`) cria `infra/.env` (0600, ignorado pelo git) com `BROWSER_WS_PATH` e `SUPABASE_SECRET_KEY` locais.

### Testes

- `pnpm --filter @dino/worker test`: unitários (config, SSRF L2, coleta, desfecho, fila, scan completo com navegador de mentira).
- `pnpm lab:up && pnpm lab:smoke`: aceite contra o laboratório real (Chromium, proxy, DNS e Supabase local de verdade).
