# API web do Dino (B2)

Todas as rotas exigem sessão (cookie do Supabase Auth) e respondem com `Cache-Control: private, no-store`.
Erros têm sempre a forma `{ "error": { "code": "...", "reason"?: "...", "fields"?: [...], "retry_after_seconds"?: n } }`.
A UI escolhe o texto pelo `code` (e `reason`), nunca por texto vindo do servidor. Tipos em `@dino/shared` (`api.ts`).

| Rota | Sucesso | Erros possíveis |
|---|---|---|
| `POST /api/projects` `{ name, url, authorization: true }` (checkbox ausente ou `false` → 422 `authorization_required`) | 201 `{ project }` | 401 `unauthenticated`, 429 `rate_limited`, 400 `invalid_request`, 422 `authorization_required`, 422 `invalid_url`, 422 `target_blocked`, 500 |
| `POST /api/scans` `{ project_id }` | 201 `{ scan_id }` | 401, 400, 404 `not_found`, 409 `scan_already_active`, 429 `daily_scan_limit`, 500 |
| `POST /api/scans/[id]/cancel` | 200 `{ ok: true }` | 401, 404 `not_found`, 409 `scan_not_cancellable`, 500 |
| `GET /api/scans/[id]` | 200 `{ scan, test_cases, artifacts }` | 401, 404, 500 |
| `GET /api/artifacts/[id]/url` | 200 `{ url, content_type, expires_in: 300 }` | 401, 404, 500 |

- `POST /api/projects`: ordem fixa sessão → rate limit (10/min por usuário) → corpo/zod → checkbox → `parseTargetUrl` → DNS → insert. O DNS é só a camada 1; a barreira real é o egress-proxy.
- Método não suportado em qualquer rota: 405 `method_not_allowed`, com `Allow` e o mesmo `Cache-Control`.
- `reason` em `invalid_url`/`target_blocked` vem dos enums de `parseTargetUrl` e `resolveAndCheck`. Nenhum IP resolvido sai na resposta.
- Recurso de outro usuário responde 404, igual a inexistente.
- A URL assinada vale 300 s e só deve ir em `<img>`.
- `daily_scan_limit` (429): 10 scans por 24 h que contam; falhas por culpa do Dino (`internal_error`, `timeout`, `worker_lost`) não contam. Teto de abuso de 30 por 24 h conta tudo. Mesmo código nos dois casos. A contagem vem de um registro de uso próprio (`scan_usage`): apagar o projeto ou o scan não zera os limites.
