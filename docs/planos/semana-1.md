# Plano técnico — Semana 1: Fundamentos do motor

**Autora:** Helena (Tech Lead)  
**Data:** 14/12/2026  
**Status:** aprovado. Decisões D1 a D8 tomadas pelo dono em 14/12 (seção 7).  
**Fonte:** `docs/especificacao-mvp.md` (seções 6, 7, 8, 12 e 16) e `docs/equipe-e-processo.md`.

**Entrega da semana (da spec):** uma URL autorizada pode ser testada por um worker isolado e gerar evidências básicas.

Em termos concretos, ao fim da semana:
1. Um usuário cria conta, entra e cadastra um projeto com URL e confirmação de autorização.
2. Clica em "Run scan". A execução entra na fila (`queued`).
3. Um worker isolado pega a execução, abre a URL num Chromium **sem acesso direto à rede**, com todo o tráfego passando por um proxy de saída que bloqueia destinos internos.
4. O worker grava: status HTTP, cadeia de redirecionamentos, erros de console, falhas de rede e 1 screenshot desktop, tudo sanitizado, em storage privado.
5. A tela da execução mostra o status e as evidências, só para o dono.

**Fora da semana 1:** descoberta de páginas (crawler), formulários, múltiplos viewports, análise com Claude, findings gerados, billing, deploy. A semana 1 não cria `findings`: a tabela existe, mas só é preenchida na semana 2.

---

## 0. Pré-requisitos do ambiente (verificado em 14/12)

| Ferramenta | Situação na máquina | Necessário para |
|---|---|---|
| Node | v22.23.5 ✓ | tudo |
| pnpm | 12.18.0 ✓ | workspaces |
| git | 2.54.0 ✓ (repositório local criado na P1) | branches/review |
| Docker | daemon 29.10.1 + Compose v5.8.1 ✓ (instalado pelo dono em 14/12) | Supabase local, isolamento do worker, testes SSRF |

O binário do Docker fica em `~/.docker/bin/docker`. Se `docker` não for encontrado no terminal, adicione `~/.docker/bin` ao `PATH` da sessão (não altere configurações globais).

Regras para executores: nada de instalação global (ferramentas como `supabase` e `playwright` entram como devDependency e rodam com `pnpm exec`), nada de push, deploy, contas ou chaves novas.

---

## 1. Estrutura de diretórios

**Decisão: monorepo com pnpm workspaces (sem Turborepo por enquanto).**  
Justificativa: a política de URL/SSRF, os enums de status e os tipos do banco precisam ser **idênticos** na web e no worker. Um pacote compartilhado evita divergência silenciosa numa regra de segurança. Um repositório também significa uma única revisão por mudança. Web e worker continuam com build e deploy independentes (o worker vira imagem Docker própria).

```
Dino/
├─ package.json                 # scripts raiz: lint, typecheck, test, check
├─ pnpm-workspace.yaml          # apps/*, packages/*
├─ tsconfig.base.json           # strict: true, noUncheckedIndexedAccess: true
├─ .nvmrc                       # 22
├─ .gitignore                   # .env*, exceto .env.example
├─ .env.example                 # só aponta para os .env.example de cada app
│
├─ apps/
│  ├─ web/                      # Next.js (App Router) + TS + Tailwind + shadcn/ui
│  │  ├─ .env.example
│  │  ├─ next.config.ts         # transpilePackages: ['@dino/shared']
│  │  ├─ src/
│  │  │  ├─ app/
│  │  │  │  ├─ (marketing)/page.tsx            # placeholder simples
│  │  │  │  ├─ (auth)/login/page.tsx
│  │  │  │  ├─ (auth)/signup/page.tsx
│  │  │  │  ├─ (auth)/forgot-password/page.tsx
│  │  │  │  ├─ auth/callback/route.ts           # troca code -> sessão
│  │  │  │  ├─ (app)/layout.tsx                 # exige sessão
│  │  │  │  ├─ (app)/dashboard/page.tsx         # lista de projetos
│  │  │  │  ├─ (app)/projects/new/page.tsx
│  │  │  │  ├─ (app)/projects/[projectId]/page.tsx
│  │  │  │  ├─ (app)/scans/[scanId]/page.tsx
│  │  │  │  └─ api/
│  │  │  │     ├─ projects/route.ts             # POST criar projeto
│  │  │  │     ├─ scans/route.ts                # POST pedir scan (RPC request_scan)
│  │  │  │     ├─ scans/[scanId]/route.ts       # GET status + test_cases
│  │  │  │     ├─ scans/[scanId]/cancel/route.ts
│  │  │  │     └─ artifacts/[artifactId]/url/route.ts  # GET URL assinada (300 s)
│  │  │  ├─ components/ui/                      # shadcn (gerado)
│  │  │  ├─ components/                         # componentes do Dino
│  │  │  ├─ lib/supabase/server.ts              # import 'server-only'
│  │  │  ├─ lib/supabase/browser.ts             # chave publishable apenas
│  │  │  ├─ lib/supabase/middleware.ts          # refresh de sessão
│  │  │  └─ middleware.ts                       # (ou proxy.ts, conforme a versão do Next)
│  │  └─ tests/{unit,e2e}/
│  │
│  └─ worker/
│     ├─ .env.example
│     ├─ src/
│     │  ├─ orchestrator/
│     │  │  ├─ main.ts            # loop: sweep -> claim -> run -> finish
│     │  │  ├─ queue.ts           # RPCs claim/extend/sweep
│     │  │  ├─ run-scan.ts        # cenário "initial_load"
│     │  │  ├─ collect.ts         # listeners de console/rede com limites
│     │  │  ├─ storage.ts         # upload no bucket privado
│     │  │  └─ logger.ts          # pino com redact
│     │  └─ browser-server/
│     │     └─ main.ts            # chromium.launchServer com proxy obrigatório
│     ├─ Dockerfile.orchestrator
│     ├─ Dockerfile.browser       # base: imagem oficial do Playwright, mesma versão do lockfile
│     └─ tests/
│
├─ packages/
│  └─ shared/                   # @dino/shared
│     ├─ src/url-policy.ts      # puro, roda no browser e no Node
│     ├─ src/ip-policy.ts       # classifica IP (ipaddr.js)
│     ├─ src/server/dns-check.ts# Node-only (dns), import 'server-only' na web
│     ├─ src/sanitize.ts        # redação de URLs e textos
│     ├─ src/schemas.ts         # zod: CreateProject, ScanConfig, Evidence
│     ├─ src/status.ts          # enums espelhando o banco
│     └─ src/db.types.ts        # gerado por `supabase gen types`
│
├─ infra/
│  ├─ docker-compose.yml        # orchestrator, browser, egress-proxy
│  ├─ docker-compose.test.yml   # + ssrf-lab (alvos falsos)
│  ├─ egress-proxy/             # config (Smokescreen) ou código (fallback Node)
│  └─ ssrf-lab/                 # fake-metadata, fake-internal, fake-public
│
├─ supabase/
│  ├─ config.jsonc             # CLI 3.x usa JSONC (não config.toml)
│  ├─ migrations/
│  │  ├─ 20261215000100_init_schema.sql
│  │  ├─ 20261215000200_rls_and_grants.sql
│  │  ├─ 20261215000300_scan_queue_rpcs.sql
│  │  └─ 20261215000400_storage.sql
│  ├─ seed.sql                  # vazio ou só dados sintéticos
│  └─ tests/                    # pgTAP: rls.test.sql, queue.test.sql, storage.test.sql
│
└─ docs/
   ├─ especificacao-mvp.md
   ├─ equipe-e-processo.md
   └─ planos/semana-1.md
```

Convenções:
- Pacote compartilhado com dois pontos de entrada: `@dino/shared` (seguro para o browser) e `@dino/shared/server` (usa `dns`, nunca importado em Client Components).
- Testes: Vitest (unidades), Playwright Test (e2e web), pgTAP via `supabase test db` (banco).
- Script raiz `pnpm check` = lint + typecheck + testes unitários. Todo PR passa nele.

---

## 2. Variáveis de ambiente (sem valores)

Regra: só nomes começando com `NEXT_PUBLIC_` vão para o navegador. **Nenhuma variável secreta pode ter esse prefixo.** Beatriz automatiza essa checagem (Q4).

### `apps/web/.env.local`
| Nome | Público? | Para que serve |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | sim | URL da API do Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | sim | chave publishable (antiga "anon"), sujeita a RLS |
| `NEXT_PUBLIC_SITE_URL` | sim | base para redirects de auth (confirmação, reset de senha) |

**A web não recebe a secret/service-role key na semana 1.** Tudo que ela faz passa por RLS ou por RPCs `security definer` com checagem de dono. Isso elimina a pior classe de vazamento.

### `apps/worker` — container `orchestrator`
| Nome | Para que serve |
|---|---|
| `SUPABASE_URL` | API do Supabase (local: `http://host.docker.internal:54321`) |
| `SUPABASE_SECRET_KEY` | secret/service-role key. **Só no orchestrator**, nunca no container do browser, nunca em logs |
| `WORKER_ID` | identificador do worker (gravado em `scans.locked_by`) |
| `WORKER_CONCURRENCY` | execuções simultâneas (semana 1: `1`) |
| `BROWSER_WS_ENDPOINT` | endpoint WebSocket do browser-server na rede `control` (inclui `BROWSER_WS_PATH`) |
| `ARTIFACTS_BUCKET` | nome do bucket privado (`scan-artifacts`) |
| `SCAN_POLL_INTERVAL_MS` | intervalo de polling da fila |
| `SCAN_LEASE_SECONDS` | duração do lease da execução (renovado por heartbeat) |
| `SCAN_MAX_DURATION_MS` | limite duro por execução |
| `NAV_TIMEOUT_MS` | timeout da navegação principal |
| `MAX_REQUESTS_PER_SCAN` | teto de requisições do browser por execução |
| `LOG_LEVEL` | nível do pino |
| `ANTHROPIC_API_KEY` | **semana 2.** Não definir na semana 1 |

### `apps/worker` — container `browser`
| Nome | Para que serve |
|---|---|
| `BROWSER_SERVER_PORT` | porta do `launchServer` (só na rede `control`) |
| `BROWSER_WS_PATH` | caminho aleatório do WebSocket (segredo de baixo valor, evita conexões acidentais) |
| `EGRESS_PROXY_URL` | proxy obrigatório do Chromium (`http://egress-proxy:<porta>`) |

### `infra/egress-proxy`
| Nome | Para que serve |
|---|---|
| `EGRESS_LISTEN_PORT` | porta do proxy na rede `sandbox` |
| `EGRESS_ALLOWED_PORTS` | portas de destino permitidas (`443`, e `80` se a decisão D5 permitir HTTP) |
| `EGRESS_MAX_CONN` / `EGRESS_CONNECT_TIMEOUT_MS` | limites de conexão |
| `DINO_ENV` | `development`, `test` ou `production` |
| `EGRESS_TEST_ALLOW_CIDR` | **somente** com `DINO_ENV=test`: libera a sub-rede do alvo falso `fake-public` do laboratório. O proxy **recusa iniciar** se essa variável existir com `DINO_ENV` diferente de `test` (falha fechada) |

O Supabase local (CLI) gera as próprias chaves. Ninguém as cola em chat, issue ou commit.

---

## 3. Migrations iniciais (SQL)

Princípios:
- Todas as tabelas filhas carregam `user_id` com **FK composta** para o pai. Isso garante, pelo banco, que o `user_id` do filho é o do dono, e deixa as políticas RLS simples e indexadas.
- Funções com `security definer` sempre com `set search_path = ''` e nomes totalmente qualificados.
- O Supabase concede tudo a `anon`/`authenticated` por padrão em tabelas novas. Por isso cada tabela recebe **`revoke all` e grants explícitos**, além de RLS.
- O cliente **não insere** em `scans`, `test_cases`, `findings` nem `scan_artifacts`. Só o worker (service role) e RPCs controladas.

### 3.1 `20261215000100_init_schema.sql`

```sql
-- Enums
create type public.scan_status as enum
  ('queued','validating','running','analyzing','completed','failed','cancelled');
create type public.test_category as enum
  ('navigation','auth','form','responsive','ux','console_network');
create type public.test_status as enum
  ('passed','failed','skipped','inconclusive');
create type public.finding_severity as enum
  ('critical','high','medium','low','info');
create type public.finding_status as enum
  ('new','resolved','ignored','unconfirmed');
create type public.artifact_type as enum
  ('screenshot','console_log','network_log','trace');

-- updated_at genérico
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- profiles
create table public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 80),
  created_at   timestamptz not null default now()
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);  -- não copia metadata controlada pelo usuário
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- projects
create table public.projects (
  id                              uuid primary key default gen_random_uuid(),
  user_id                         uuid not null default auth.uid()
                                    references auth.users(id) on delete cascade,
  name                            text not null check (char_length(name) between 1 and 100),
  base_url                        text not null check (
                                    char_length(base_url) <= 2048
                                    and base_url ~ '^https?://[^\s/?#@]+([/?#][^\s]*)?$'),
  authorization_statement_version text not null check (authorization_statement_version in ('v1')),
  authorization_confirmed_at      timestamptz not null default now(),
  created_at                      timestamptz not null default now(),
  updated_at                      timestamptz not null default now(),
  unique (id, user_id)
);
create index projects_user_id_idx on public.projects (user_id, created_at desc);
create trigger projects_set_updated_at before update on public.projects
  for each row execute function public.set_updated_at();
-- base_url é imutável (sem grant de update). Outra URL exige outro projeto e nova confirmação de autorização.

-- scans
create table public.scans (
  id                  uuid primary key default gen_random_uuid(),
  project_id          uuid not null,
  user_id             uuid not null,
  status              public.scan_status not null default 'queued',
  target_url          text not null check (char_length(target_url) <= 2048), -- cópia do base_url no momento do pedido
  config              jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object'),
  summary             jsonb check (summary is null or jsonb_typeof(summary) = 'object'),
  error_code          text check (error_code is null or error_code in
                        ('target_blocked','invalid_target','timeout','worker_lost','internal_error')),
  error_message       text check (error_message is null or char_length(error_message) <= 500),
  attempts            smallint not null default 0,
  locked_by           text,
  lease_expires_at    timestamptz,
  cancel_requested_at timestamptz,
  started_at          timestamptz,
  finished_at         timestamptz,
  created_at          timestamptz not null default now(),
  unique (id, user_id),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete cascade
);
create index scans_user_created_idx    on public.scans (user_id, created_at desc);
create index scans_project_created_idx on public.scans (project_id, created_at desc);
create index scans_queue_idx           on public.scans (created_at) where status = 'queued';
-- no máximo 1 execução ativa por usuário (semana 1), garantido pelo banco
create unique index scans_one_active_per_user on public.scans (user_id)
  where status in ('queued','validating','running','analyzing');

-- test_cases
create table public.test_cases (
  id         uuid primary key default gen_random_uuid(),
  scan_id    uuid not null,
  user_id    uuid not null,
  category   public.test_category not null,
  name       text not null check (char_length(name) between 1 and 200),
  status     public.test_status not null,
  expected   text check (expected is null or char_length(expected) <= 2000),
  observed   text check (observed is null or char_length(observed) <= 4000),
  evidence   jsonb not null default '{}'::jsonb check (jsonb_typeof(evidence) = 'object'),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (scan_id, user_id) references public.scans (id, user_id) on delete cascade
);
create index test_cases_scan_idx on public.test_cases (scan_id);
create index test_cases_user_idx on public.test_cases (user_id);

-- findings (criada agora, preenchida a partir da semana 2)
create table public.findings (
  id                 uuid primary key default gen_random_uuid(),
  scan_id            uuid not null,
  user_id            uuid not null,
  test_case_id       uuid,
  title              text not null check (char_length(title) between 1 and 200),
  description        text check (description is null or char_length(description) <= 4000),
  severity           public.finding_severity not null,
  confidence         numeric(3,2) not null check (confidence between 0 and 1),
  steps_to_reproduce jsonb not null default '[]'::jsonb check (jsonb_typeof(steps_to_reproduce) = 'array'),
  evidence_refs      jsonb not null default '[]'::jsonb check (jsonb_typeof(evidence_refs) = 'array'),
  recommendation     text check (recommendation is null or char_length(recommendation) <= 4000),
  fix_prompt         text check (fix_prompt is null or char_length(fix_prompt) <= 8000),
  source             text not null default 'rule' check (source in ('rule','ai')), -- observado x interpretado pela IA
  status             public.finding_status not null default 'new',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  foreign key (scan_id, user_id) references public.scans (id, user_id) on delete cascade,
  foreign key (test_case_id, user_id) references public.test_cases (id, user_id)
    on delete set null (test_case_id)
);
create index findings_scan_idx on public.findings (scan_id);
create index findings_user_idx on public.findings (user_id);
create trigger findings_set_updated_at before update on public.findings
  for each row execute function public.set_updated_at();

-- scan_artifacts
create table public.scan_artifacts (
  id            uuid primary key default gen_random_uuid(),
  scan_id       uuid not null,
  user_id       uuid not null,
  storage_path  text not null unique
                  check (storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[A-Za-z0-9._-]{1,100}$'),
  artifact_type public.artifact_type not null,
  content_type  text not null check (content_type in ('image/png','image/jpeg','application/json')),
  size_bytes    integer check (size_bytes between 0 and 10485760),
  metadata      jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at    timestamptz not null default now(),
  foreign key (scan_id, user_id) references public.scans (id, user_id) on delete cascade,
  -- o caminho no storage é sempre {user_id}/{scan_id}/{arquivo}
  check (split_part(storage_path, '/', 1) = user_id::text
     and split_part(storage_path, '/', 2) = scan_id::text)
);
create index scan_artifacts_scan_idx on public.scan_artifacts (scan_id);
create index scan_artifacts_user_idx on public.scan_artifacts (user_id);
```

### 3.2 `20261215000400_storage.sql`

```sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('scan-artifacts', 'scan-artifacts', false, 10485760,
        array['image/png','image/jpeg','application/json'])
on conflict (id) do nothing;
```
(As políticas do storage estão na seção 4.)

### 3.3 `20261215000300_scan_queue_rpcs.sql`

Fila em Postgres com `FOR UPDATE SKIP LOCKED` e lease (ver decisão D3).

```sql
-- Usuário pede um scan. Única forma de criar linha em scans pelo cliente.
create function public.request_scan(p_project_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid := auth.uid();
  v_url  text;
  v_id   uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select p.base_url into v_url
  from public.projects p
  where p.id = p_project_id and p.user_id = v_uid;
  if v_url is null then
    raise exception 'project_not_found' using errcode = 'P0002';
  end if;

  if (select count(*) from public.scans s
      where s.user_id = v_uid and s.created_at > now() - interval '24 hours') >= 10 then
    raise exception 'daily_scan_limit' using errcode = 'P0001';
  end if;

  begin
    insert into public.scans (project_id, user_id, target_url, config)
    values (p_project_id, v_uid, v_url,
            jsonb_build_object('profile','default','viewports', jsonb_build_array('desktop')))
    returning id into v_id;
  exception when unique_violation then
    raise exception 'scan_already_active' using errcode = 'P0001';
  end;

  return v_id;
end;
$$;

-- Usuário cancela. Em fila: cancela na hora. Em execução: marca pedido e o worker encerra.
create function public.cancel_scan(p_scan_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.scans s
     set cancel_requested_at = now(),
         status      = case when s.status = 'queued' then 'cancelled'::public.scan_status else s.status end,
         finished_at = case when s.status = 'queued' then now() else s.finished_at end
   where s.id = p_scan_id
     and s.user_id = auth.uid()
     and s.status in ('queued','validating','running','analyzing');
  if not found then
    raise exception 'scan_not_cancellable' using errcode = 'P0001';
  end if;
end;
$$;

-- Worker pega o próximo item (também recupera leases vencidos, até 3 tentativas).
create function public.claim_next_scan(p_worker_id text, p_lease_seconds int default 120)
returns setof public.scans
language plpgsql security definer set search_path = '' as $$
begin
  return query
  update public.scans s
     set status           = 'validating',
         locked_by        = p_worker_id,
         lease_expires_at = now() + make_interval(secs => p_lease_seconds),
         attempts         = s.attempts + 1,
         started_at       = coalesce(s.started_at, now())
   where s.id = (
     select q.id from public.scans q
      where q.cancel_requested_at is null
        and q.attempts < 3
        and (q.status = 'queued'
             or (q.status in ('validating','running','analyzing') and q.lease_expires_at < now()))
      order by q.created_at
      for update skip locked
      limit 1)
  returning s.*;
end;
$$;

-- Heartbeat. Retorna false se o worker perdeu o lock ou se houve pedido de cancelamento.
create function public.extend_scan_lease(p_scan_id uuid, p_worker_id text, p_lease_seconds int default 120)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_ok boolean;
begin
  update public.scans s
     set lease_expires_at = now() + make_interval(secs => p_lease_seconds)
   where s.id = p_scan_id and s.locked_by = p_worker_id
     and s.status in ('validating','running','analyzing')
     and s.cancel_requested_at is null
  returning true into v_ok;
  return coalesce(v_ok, false);
end;
$$;

-- Faxina: leases vencidos sem tentativas restantes -> failed; cancelados em execução -> cancelled.
create function public.sweep_stale_scans() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  with upd as (
    update public.scans s
       set status        = case when s.cancel_requested_at is not null
                                then 'cancelled'::public.scan_status
                                else 'failed'::public.scan_status end,
           error_code    = case when s.cancel_requested_at is not null then null else 'worker_lost' end,
           error_message = case when s.cancel_requested_at is not null then null
                                else 'The test runner stopped unexpectedly. This is not a problem in your app.' end,
           finished_at   = now(),
           locked_by     = null
     where s.status in ('validating','running','analyzing')
       and s.lease_expires_at < now()
       and (s.attempts >= 3 or s.cancel_requested_at is not null)
    returning 1)
  select count(*) into v_count from upd;
  return v_count;
end;
$$;

-- Permissões das funções
revoke all on function public.request_scan(uuid)                    from public, anon;
revoke all on function public.cancel_scan(uuid)                     from public, anon;
revoke all on function public.claim_next_scan(text, int)            from public, anon, authenticated;
revoke all on function public.extend_scan_lease(uuid, text, int)    from public, anon, authenticated;
revoke all on function public.sweep_stale_scans()                   from public, anon, authenticated;
revoke all on function public.handle_new_user()                     from public, anon, authenticated;
grant execute on function public.request_scan(uuid)                 to authenticated;
grant execute on function public.cancel_scan(uuid)                  to authenticated;
grant execute on function public.claim_next_scan(text, int)         to service_role;
grant execute on function public.extend_scan_lease(uuid, text, int) to service_role;
grant execute on function public.sweep_stale_scans()                to service_role;
```

O worker finaliza a execução com um `update` direto (service role), sempre filtrando por `id` **e** `locked_by = WORKER_ID`, limpando `locked_by`/`lease_expires_at` e preenchendo `finished_at`.

---

## 4. Políticas RLS e grants (`20261215000200_rls_and_grants.sql`)

### Matriz de acesso para `authenticated` (`anon` não acessa nada)

| Tabela | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| profiles | próprio | — (trigger) | `display_name` do próprio | — (cascata de auth.users) |
| projects | próprios | próprios (`name`, `base_url`, `authorization_statement_version`) | só `name` | próprios (cascata apaga scans e filhos) |
| scans | próprios | — (só via `request_scan`) | — (só via `cancel_scan`) | — (via projeto) |
| test_cases | próprios | — | — | — |
| findings | próprios | — | só `status` | — |
| scan_artifacts | próprios | — | — | — |
| storage `scan-artifacts` | objetos sob `{auth.uid()}/` | — | — | objetos sob `{auth.uid()}/` |

```sql
-- 1) RLS ligado em tudo
alter table public.profiles       enable row level security;
alter table public.projects       enable row level security;
alter table public.scans          enable row level security;
alter table public.test_cases     enable row level security;
alter table public.findings       enable row level security;
alter table public.scan_artifacts enable row level security;

-- 2) Grants explícitos (remove o padrão amplo do Supabase)
revoke all on public.profiles, public.projects, public.scans,
              public.test_cases, public.findings, public.scan_artifacts
  from anon, authenticated;

grant select                                                   on public.profiles       to authenticated;
grant update (display_name)                                    on public.profiles       to authenticated;
grant select, delete                                           on public.projects       to authenticated;
grant insert (name, base_url, authorization_statement_version) on public.projects       to authenticated;
grant update (name)                                            on public.projects       to authenticated;
grant select                                                   on public.scans          to authenticated;
grant select                                                   on public.test_cases     to authenticated;
grant select                                                   on public.findings       to authenticated;
grant update (status)                                          on public.findings       to authenticated;
grant select                                                   on public.scan_artifacts to authenticated;

-- 3) Políticas (padrão (select auth.uid()) para o planner cachear o valor)
create policy profiles_select_own on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy projects_select_own on public.projects
  for select to authenticated using (user_id = (select auth.uid()));
create policy projects_insert_own on public.projects
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy projects_update_own on public.projects
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy projects_delete_own on public.projects
  for delete to authenticated using (user_id = (select auth.uid()));

create policy scans_select_own on public.scans
  for select to authenticated using (user_id = (select auth.uid()));

create policy test_cases_select_own on public.test_cases
  for select to authenticated using (user_id = (select auth.uid()));

create policy findings_select_own on public.findings
  for select to authenticated using (user_id = (select auth.uid()));
create policy findings_update_status_own on public.findings
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy scan_artifacts_select_own on public.scan_artifacts
  for select to authenticated using (user_id = (select auth.uid()));

-- 4) Storage (em 20261215000400_storage.sql, depois do bucket)
create policy artifacts_select_own on storage.objects
  for select to authenticated
  using (bucket_id = 'scan-artifacts'
         and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy artifacts_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'scan-artifacts'
         and (storage.foldername(name))[1] = (select auth.uid())::text);
-- Sem insert/update para authenticated: só o worker (service role) grava artefatos.
```

Notas:
- A web gera URLs assinadas com a **sessão do usuário** (`createSignedUrl`, expiração de 300 s). A política de SELECT acima é o que autoriza. A web não usa service role.
- Apagar um projeto apaga as linhas em cascata, mas **não** apaga os arquivos do storage. Na semana 1, a rota de exclusão de projeto não existe na UI. A exclusão completa (storage + linhas) fica para a semana 3 (Júlia), já coberta pela política `artifacts_delete_own`.
- Regra permanente: toda migration nova que cria tabela em `public` traz `enable row level security` + `revoke all` + grants explícitos. Um teste pgTAP (Q2) falha se alguma tabela de `public` estiver sem RLS.

---

## 5. Desenho do worker Playwright isolado e da proteção SSRF

### 5.1 Topologia (docker compose)

```mermaid
flowchart LR
  subgraph egress["rede egress (com internet)"]
    ORCH["orchestrator<br/>Node, tem SUPABASE_SECRET_KEY<br/>nunca acessa a URL do alvo"]
    PROXY["egress-proxy<br/>política: só IP público,<br/>portas 443/80, DNS fixado"]
  end
  subgraph control["rede control (internal: true)"]
    BR1["browser"]
  end
  subgraph sandbox["rede sandbox (internal: true)"]
    BR2["browser"]
  end
  ORCH -- "ws: Playwright protocol" --> BR1
  BR2 -- "HTTP CONNECT" --> PROXY
  PROXY -- "conexão ao IP já validado" --> NET(("Internet pública"))
  ORCH --> SB[("Supabase<br/>DB + Storage")]
```

Três containers e três redes:

| Container | Redes | Segredos | Pode chegar em |
|---|---|---|---|
| `orchestrator` | `egress`, `control` | `SUPABASE_SECRET_KEY` | Supabase; o browser via WebSocket |
| `browser` (Chromium) | `control`, `sandbox` (ambas `internal: true`) | nenhum | **só** o proxy. Não tem rota para a internet nem para a rede do host |
| `egress-proxy` | `sandbox`, `egress` | nenhum | internet pública, após a checagem de IP |

O ponto central: **o Chromium não tem rota de rede própria.** Mesmo que uma página use WebSocket, WebRTC, um service worker ou um bug do browser, o único caminho para fora é o proxy, e o proxy decide pelo **IP resolvido**, não pela string da URL. Isso cobre DNS rebinding, redirecionamentos, subrecursos e IPs ofuscados (decimal, octal, IPv6 mapeado).

### 5.2 As 4 camadas de defesa SSRF

| # | Onde | O que faz | Autoritativa? |
|---|---|---|---|
| 1 | Web (`POST /api/projects`), `@dino/shared/url-policy` + `server/dns-check` | Regras de string + resolução DNS para dar feedback rápido ao usuário | Não (UX) |
| 2 | Orchestrator, antes de navegar | Reaplica a camada 1 sobre `scans.target_url` (o banco não é confiável: o projeto pode ter sido inserido direto via API) | Não |
| 3 | **egress-proxy** | Resolve DNS, exige que **todos** os IPs sejam públicos, conecta **no IP validado** (sem segunda resolução), restringe portas, limita conexões e tempo | **Sim** |
| 4 | **Rede Docker** (`internal: true`) + firewall do host em produção | Garante que o browser não tem outro caminho além do proxy | **Sim** |

Regras de string (camadas 1 e 2), em `url-policy.ts`:
- **Antes** do `new URL`, checar o texto bruto (seção 7.4-1): só string; `trim`; rejeitar espaço, caractere de controle e `\` em qualquer posição; exigir `http://` ou `https://` literal seguido de host. O WHATWG engole `\n`/`\t`, trata `\` como `/` e aceita `https:x`.
- Parse com WHATWG `URL` (normaliza `http://2130706433`, `0x7f.1`, etc. **antes** de checar).
- Depois do parse: rótulos de 1 a 63 caracteres, nome com no máximo 253 (rejeita `example..com` e `.example.com`).
- Protocolo `https:` (e `http:` se a decisão D5 permitir). Nada de `file:`, `data:`, `javascript:`, `ftp:`, `ws:`, `chrome:`.
- Sem `username`/`password`. Sem porta explícita diferente da padrão.
- Hostname não pode ser IP literal (v4 ou v6). Precisa ter ponto. Bloquear `localhost`, `*.localhost`, `*.local`, `*.internal`, `*.home.arpa`, `*.lan`, e o nome sem ponto.
- Tamanho máximo de 2048. Descartar o fragmento (`#...`).

Política de IP (camadas 1 a 3), em `ip-policy.ts`: **lista de permissão explícita, não de bloqueio.** **Nunca** decidir por `range() === 'unicast'`: o `ipaddr.js` devolve `unicast` para `4000::1` e `::7f00:1`. A regra completa está em 7.1-4 e 7.4-2: entrada só em forma canônica (falha fechada para `127.1`, `1.2.3`, `08.8.8.8`); IPv6 só dentro de `2000::/3` menos a lista negada; IPv4 mapeado **só** `::ffff:0:0/96`, decidido pelos 16 bytes e, quando houver sufixo com ponto, pelo prefixo do texto (o `ipaddr.js` reescreve `::8.8.8.8` como mapeado). NAT64, 6to4, Teredo e IPv4-compatível são negados. Ficam negados, entre outros: `0/8`, `10/8`, `100.64/10` (CGNAT, usado por metadata de algumas nuvens), `127/8`, `169.254/16` (metadata AWS/GCP/Azure), `168.63.129.16/32` (WireServer da Azure, IP público), `172.16/12`, `192.168/16`, `198.18/15`, multicast, reservados, `::1`, `fc00::/7`, `fe80::/10`, `fd00:ec2::254`.

**Implementação do proxy (Caio, W2):** spike de até 4 h com o **Smokescreen** (proxy de saída open source da Stripe, feito para esse caso). Ele é aceito se passar **toda** a matriz Q1. Senão, o fallback é `infra/egress-proxy` em Node (~200 linhas) usando o mesmo `ip-policy.ts`:
- só `CONNECT host:443` (e requisições HTTP absolutas para `:80`, se D5 permitir);
- `dns.lookup(host, { all: true })` com timeout de 3 s, todos os IPs públicos, socket aberto **no IP** escolhido;
- teto de conexões simultâneas, timeout de conexão e ociosidade, teto de bytes por conexão;
- log de negações com host e motivo, **sem path nem query**.

Em qualquer caso: `EGRESS_TEST_ALLOW_CIDR` só vale em `DINO_ENV=test`, e o proxy falha fechado se a variável aparecer fora de teste.

### 5.3 Container `browser`

- Base: imagem oficial do Playwright, **na mesma versão** do pacote `playwright` do lockfile.
- Processo: `browser-server/main.ts` chama `chromium.launchServer({ host: <IP do container na rede control>, port, wsPath: BROWSER_WS_PATH, proxy: { server: EGRESS_PROXY_URL, bypass: '<-loopback>' }, chromiumSandbox: true, args: ['--force-webrtc-ip-handling-policy=disable_non_proxied_udp'] })`. **Nunca `0.0.0.0` nem loopback** (seção 7.4-3, D-4): o Chromium não manda loopback pelo proxy por padrão, e uma página escaneada alcançaria o próprio `launchServer` e controlaria o browser.
- Hardening no compose: usuário não root (`pwuser`), `read_only: true` com `tmpfs` para `/tmp` e o perfil do Chromium, `cap_drop: [ALL]`, `pids_limit`, `mem_limit` ~2 GB, `cpus` 1.5, `shm_size: 1gb` (em vez de `ipc: host`), `init: true`.
- **Proibido `--no-sandbox`.** Para o sandbox do Chromium funcionar como não root, seguir a seção Docker da documentação do Playwright (perfil seccomp recomendado). Se não funcionar, **parar e escalar para Helena**. Não desligar o sandbox para "fazer passar".
- Sem variáveis secretas e sem volume montado do host.

### 5.4 Container `orchestrator` e o cenário `initial_load`

Loop (`main.ts`):
1. `sweep_stale_scans()`.
2. `claim_next_scan(WORKER_ID, SCAN_LEASE_SECONDS)`. Se vier vazio, espera `SCAN_POLL_INTERVAL_MS`.
3. Inicia o heartbeat (`extend_scan_lease` a cada lease/3). Se retornar `false`, aborta pelo `AbortController` (cancelamento ou lock perdido).
4. Executa `run-scan.ts` com teto `SCAN_MAX_DURATION_MS`.
5. Finaliza (update filtrado por `locked_by`) e para o heartbeat.

`run-scan.ts` (semana 1: um único caso, `navigation / initial_load`):
1. Revalida `target_url` (camada 2). Se for inválida ou bloqueada: `status=failed`, `error_code=target_blocked|invalid_target`, mensagem sanitizada e **nenhum** test_case. É "o Dino não testou", não "o app falhou".
2. `status=running`. `chromium.connect(BROWSER_WS_ENDPOINT)`.
3. `browser.newContext({ acceptDownloads: false, serviceWorkers: 'block', ignoreHTTPSErrors: false, permissions: [], viewport: { width: 1440, height: 900 }, locale: 'en-US' })`. Um contexto novo por execução, fechado no `finally`. **Sem trace nem HAR na semana 1** (eles guardam cookies e corpos de resposta).
4. Proteções na página:
   - `page.route('**/*')`: aborta portas não padrão e passa do `MAX_REQUESTS_PER_SCAN`;
   - `page.on('dialog')` → `dismiss()`;
   - novas abas/popups (`context.on('page')`) → fechar;
   - nenhum clique, nenhum envio de formulário.
5. Coletores com limites (`collect.ts`): console `error`/`warning` (máx. 50, 500 caracteres cada), `pageerror` (máx. 20), `requestfailed` (máx. 50), respostas ≥ 400 (máx. 50). **Nunca** coletar headers, cookies ou corpos.
6. `page.goto(url, { waitUntil: 'load', timeout: NAV_TIMEOUT_MS })`, depois `waitForLoadState('networkidle', { timeout: 5000 })` em modo tolerante.
7. Screenshot do viewport (PNG) com `mask` em `input[type=password], input[type=email], input[type=tel], [autocomplete^="cc-"]`.
8. Upload em `scan-artifacts/{user_id}/{scan_id}/{uuid}.png`, com insert em `scan_artifacts` (type, content_type, size, metadata `{ viewport: 'desktop' }`).
9. Insere o `test_case`:

| Situação observada | `test_cases.status` | `scans.status` |
|---|---|---|
| Documento final 2xx/3xx | `passed` | `completed` |
| Documento final 4xx/5xx | `failed` (o app respondeu com erro) | `completed` |
| DNS inexistente, conexão recusada, TLS inválido, timeout de navegação | `inconclusive` (motivo em `observed`) | `completed` |
| Proxy negou o destino (ex.: redirect para IP interno), **confirmado pelo registro de negação do proxy** (7.4-4) | `inconclusive` + `evidence.blocked_by_policy = true` | `completed` |
| Falha de túnel sem registro de negação | `inconclusive` (motivo em `observed`), **sem** `blocked_by_policy` | `completed` |
| Subrecurso negado pelo proxy, documento final 2xx | `passed`; o item entra em `failed_requests` com `blocked_by_policy: true` (7.4-5) | `completed` |
| Erro do próprio Dino (browser caiu, upload falhou, teto global estourou) | — | `failed`, `error_code=internal_error\|timeout` |
| Cancelamento | — | `cancelled` |

`evidence` (JSON sanitizado): `final_url`, `http_status`, `redirect_chain` (máx. 10), `timing_ms` (`domcontentloaded`/`load`), `page_title` (máx. 200), `console`, `page_errors`, `failed_requests`, `error_responses`, `artifact_ids`.

`summary` do scan: `{ checks_run: 1, checks_skipped: [...], viewports: ['desktop'], duration_ms }`. Os itens fora da semana 1 vão em `checks_skipped`, com motivo "not available yet". A transparência começa já.

### 5.5 Sanitização (`@dino/shared/sanitize.ts`)

- **URLs:** manter origem + path. Na query, manter as chaves e trocar os valores por `[redacted]`. Remover fragmento e userinfo.
- **Texto:** redigir e-mails, JWT (`eyJ…\.eyJ…\.`), `Bearer …`, sequências hex/base64 com 32+ caracteres, prefixos `sk-`, `sb_secret_`, `sb_publishable_`, e tudo depois de `cookie:` ou `set-cookie:`. Truncar.
- **Logger (pino):** `redact` para `*.key`, `*.token`, `*.authorization`, `*.cookie`, `SUPABASE_SECRET_KEY`. As URLs vão para o log já sanitizadas.
- **Regra:** o orchestrator **nunca** faz `fetch` na URL do alvo. Só o browser, via proxy. Um lint (`no-restricted-globals`/`no-restricted-imports` para `fetch`, `http`, `undici` fora de `storage.ts`/supabase-js) protege isso.

### 5.6 Produção (para registro; deploy não acontece na semana 1)

A mesma topologia precisa existir no host do worker (decisão D4). Além das redes internas, o host aplica uma regra de firewall bloqueando a saída dos containers para `169.254.169.254`, RFC 1918 e a rede do próprio provedor, exceto o que o orchestrator precisa. É a defesa em profundidade caso a configuração do compose mude.

---

## 6. Tarefas por executor

Branches: `feat/<area>-<tema>`. Cada PR termina com: arquivos alterados, testes rodados e limitações. Merge na `main` só depois da revisão da Helena e da validação da Beatriz. Tudo local, sem push.

### Ordem e dependências

```mermaid
flowchart TD
  D1{{"D1: runtime Docker<br/>(decisão do dono)"}}
  P1["P1 Pedro: monorepo + web base + git init"]
  Q1["Q1 Beatriz: matriz SSRF + casos RLS"]
  W1["W1 Caio: url-policy, ip-policy, sanitize"]
  B1["B1 Júlia: Supabase local + migrations + RLS + storage"]
  P2["P2 Pedro: auth"]
  B2["B2 Júlia: API web"]
  W2["W2 Caio: egress-proxy"]
  W3["W3 Caio: container browser"]
  Q2["Q2 Beatriz: testes pgTAP"]
  Q3["Q3 Beatriz: testes SSRF integrados"]
  W4["W4 Caio: orchestrator + initial_load"]
  P3["P3 Pedro: telas mínimas"]
  Q4["Q4 Beatriz: e2e + checagem de vazamento"]
  H["Helena: revisões e merge"]
  P1 --> W1 & B1 & P2
  Q1 --> W1 & Q2 & Q3
  D1 --> B1 & W2 & W3
  B1 --> P2 & B2 & Q2 & W4
  W1 --> B2 & W2 & W4
  W2 --> W3 --> Q3
  W3 --> W4
  P2 --> P3
  B2 --> P3
  W4 --> Q4
  P3 --> Q4
  Q2 & Q3 & Q4 --> H
```

Sugestão de calendário (cerca de 6 dias úteis, de 15 a 22/12, com Docker disponível no primeiro dia):

```mermaid
gantt
  dateFormat YYYY-MM-DD
  excludes weekends
  title Semana 1
  section Pedro
  P1 monorepo e web base    :p1, 2026-12-15, 1d
  P2 auth                   :p2, 2026-12-16, 2d
  P3 telas mínimas          :p3, 2026-12-18, 2d
  section Júlia
  B1 migrations e RLS       :b1, 2026-12-16, 1d
  B2 API web                :b2, 2026-12-17, 1d
  section Caio
  W1 políticas URL/IP       :w1, 2026-12-16, 1d
  W2 egress-proxy           :w2, 2026-12-17, 1d
  W3 container browser      :w3, 2026-12-18, 1d
  W4 orchestrator           :w4, 2026-12-21, 2d
  section Beatriz
  Q1 matriz SSRF e RLS      :q1, 2026-12-15, 1d
  Q2 testes pgTAP           :q2, 2026-12-17, 1d
  Q3 testes SSRF integrados :q3, 2026-12-18, 2d
  Q4 e2e e vazamentos       :q4, 2026-12-22, 1d
```
(Se o Docker atrasar, W2, W3, W4, Q2 e Q3 atrasam juntos. O caminho crítico é o do Caio.)

### Pedro (front)

**P1: fundação do monorepo e do app web** (sem dependências)
- `git init`, `.gitignore`, raiz com pnpm workspaces, `tsconfig.base.json` strict, ESLint + Prettier, `.nvmrc`.
- `apps/web`: Next.js (versão estável atual, App Router, `src/`), Tailwind, shadcn/ui init com `button, input, label, card, form, badge, sonner`.
- `packages/shared` vazio, mas plugado (`transpilePackages`), com Vitest configurado.
- Aceite: `pnpm install && pnpm check && pnpm --filter web build` passam. Existe `apps/web/.env.example` com os nomes da seção 2. Nenhuma ocorrência de "VibeCheck". O commit inicial está na `main`.

**P2: autenticação** (depende de P1 e B1)
- Clientes `@supabase/ssr`: `server.ts` (com `import 'server-only'`), `browser.ts`, refresh de sessão no middleware.
- Páginas de signup, login, logout, forgot/reset password. `auth/callback/route.ts`. O grupo `(app)` redireciona para `/login` sem sessão.
- Aceite:
  - sem sessão, `/dashboard` redireciona para `/login`;
  - signup → e-mail de confirmação no Mailpit/Inbucket local → login funciona;
  - logout limpa a sessão;
  - nenhum import de `lib/supabase/server` em Client Component (o build quebra se houver);
  - mensagens de erro de auth são genéricas (não revelam se o e-mail existe).

**P3: telas mínimas funcionais** (depende de P2 e B2; o design definitivo da Marina entra na semana 3)
- Dashboard (lista de projetos e último scan). Novo projeto: nome, URL, checkbox **obrigatório** "I own this app or have explicit permission to test it", e um texto curto do que será testado e do que não será.
- Página do projeto com o botão "Run scan" (desabilitado se houver scan ativo).
- Página do scan: status com polling de 3 s até o estado final, botão Cancel, e as evidências: screenshot via URL assinada, status HTTP, redirects, console, falhas de rede.
- Aceite:
  - os erros da API (`target_blocked`, `scan_already_active`, `daily_scan_limit`) aparecem em inglês claro;
  - `failed` do scan aparece como "We couldn't test your app" (nunca como bug do app);
  - `inconclusive` aparece separado de `failed`;
  - tudo navegável por teclado e legível em 375 px de largura;
  - o texto de evidência é renderizado como texto puro (nada de `dangerouslySetInnerHTML`).

### Júlia (back)

**B1: Supabase local, migrations, RLS e storage** (depende de P1 e D1)
- `supabase` como devDependency. `pnpm exec supabase init/start`. As 4 migrations da seção 3/4, **exatamente como no plano**. Divergência é pergunta para a Helena.
- `supabase gen types` → `packages/shared/src/db.types.ts` (script `pnpm db:types`).
- Aceite:
  - `pnpm exec supabase db reset` roda limpo do zero;
  - os tipos gerados compilam;
  - criar um usuário no Studio local gera `profiles`;
  - `request_scan` chamado duas vezes seguidas retorna `scan_already_active` na segunda.
- **Gate:** revisão da Helena antes de qualquer outra tarefa depender da `main`.

**B2: API web** (depende de B1 e W1)
- `POST /api/projects`: zod (`CreateProject`) + `parseTargetUrl` + `dns-check` (camada 1). Insere com a sessão do usuário, com `authorization_statement_version='v1'` só se o checkbox vier `true`.
- `POST /api/scans` → `rpc('request_scan')`. `POST /api/scans/[id]/cancel` → `rpc('cancel_scan')`.
- `GET /api/scans/[id]`: scan + test_cases + artifacts (RLS).
- `GET /api/artifacts/[id]/url`: confere via RLS que o artefato é do usuário e devolve `createSignedUrl(path, 300)`.
- Erros mapeados para códigos estáveis (`invalid_url`, `target_blocked`, `scan_already_active`, `daily_scan_limit`, `not_found`) sem vazar a mensagem do Postgres.
- Aceite:
  - testes de rota com Vitest cobrindo os casos acima;
  - o usuário B recebe 404 (não 403) para recursos do usuário A;
  - nenhum uso de secret key em `apps/web` (grep no PR);
  - logs sem URL completa nem tokens.

### Caio (worker e automação)

**W1: políticas compartilhadas** (depende de P1 e Q1)
- `url-policy.ts`, `ip-policy.ts`, `server/dns-check.ts` (resolver injetável para testes) e `sanitize.ts`, conforme 5.2 e 5.5.
- Aceite: 100% da parte "unidade" da matriz Q1 passa (Vitest), incluindo IPs ofuscados, IPv6 mapeado, `[::1]`, `0.0.0.0`, userinfo, portas, esquemas e nomes especiais. A cobertura de linhas desses 4 arquivos fica em 95% ou mais.

**W2: egress-proxy** (depende de W1 e D1)
- Spike do Smokescreen (até 4 h) com a decisão registrada no PR. Fallback em Node com `ip-policy.ts`.
- Aceite (dentro do compose de teste):
  - nega `fake-metadata`, `fake-internal`, `host.docker.internal`, `127.0.0.1.nip.io` e porta 22 de host público;
  - permite `fake-public` (só em `DINO_ENV=test`) e `example.com:443`;
  - não abre conexão para o IP de uma segunda resolução (teste de rebinding com resolver controlado);
  - não sobe com `EGRESS_TEST_ALLOW_CIDR` fora de `test`.

**W3: container browser** (depende de W2)
- `Dockerfile.browser` + `browser-server/main.ts` + serviço no compose (seção 5.3).
- Aceite:
  - de dentro do container, uma conexão direta a `1.1.1.1:443` e a `host.docker.internal` **falha**;
  - via proxy, `example.com` abre;
  - `chromiumSandbox: true` ativo, sem `--no-sandbox` (verificado com `chrome://sandbox` numa página de teste ou nos argumentos do processo);
  - `env` do container sem nenhuma variável secreta;
  - processo como não root.

**W4: orchestrator e cenário `initial_load`** (depende de B1, W1 e W3)
- Seção 5.4 completa: fila, heartbeat, cancelamento, teto global, coletores, screenshot mascarado, upload, test_case e finalização.
- Aceite:
  - scan para `fake-public` termina `completed` com test_case `passed`, screenshot no bucket e evidência sanitizada;
  - alvo que retorna 500 dá test_case `failed`;
  - redirect de `fake-public` para `fake-metadata` dá `inconclusive` com `blocked_by_policy`;
  - `target_url` bloqueada no banco (inserida via SQL) dá scan `failed/target_blocked` **sem** tentar navegar (o proxy não registra conexão);
  - matar o orchestrator no meio da execução faz outro worker retomar após o lease; na 3ª queda, o scan fica `failed/worker_lost`;
  - cancelar durante `running` encerra em até 1 lease;
  - nenhum segredo nos logs (grep automatizado).

### Beatriz (QA)

**Q1: matriz de testes SSRF e RLS** (sem dependências; entregar no dia 1, antes do código do Caio)
- `docs/planos/semana-1-matriz-ssrf.md` com entradas e resultado esperado, em duas partes:
  - **unidade** (strings e IPs, ao menos 60 casos);
  - **integração** (via proxy/browser: metadata, rede interna, rebinding, redirects 301/302/307 para interno, `<img>`/`fetch`/WebSocket da página para interno, porta não padrão).
- Especificação dos alvos do `ssrf-lab`: `fake-public` (páginas 200, 404, 500, redirect para interno, página que faz `fetch` para interno) e `fake-metadata`/`fake-internal` (que registram cada requisição recebida, para provar que **nada chegou**).
- Casos RLS: matriz da seção 4 × usuários A, B e anon.
- Aceite: revisado pela Helena; cada caso tem ID estável (`SSRF-U-001`, `SSRF-I-001`, `RLS-001`).

**Q2: testes pgTAP** (depende de B1 e Q1)
- `supabase/tests/*.test.sql`:
  - isolamento A×B em todas as tabelas e no storage;
  - anon sem acesso;
  - `authenticated` não insere em `scans`/`test_cases`/`findings`/`scan_artifacts`;
  - não altera `findings.severity` nem `projects.base_url`;
  - `request_scan` em projeto alheio falha;
  - `claim_next_scan` negado a `authenticated`;
  - **toda tabela de `public` tem RLS ligado** (consulta em `pg_tables`/`pg_class`).
- Aceite: `pnpm exec supabase test db` verde, e falha se uma política for removida (provar com uma mutação manual uma vez).

**Q3: testes SSRF integrados** (depende de W3)
- `docker-compose.test.yml` + runner que executa a parte de integração da matriz.
- Aceite: 100% verde, e `fake-metadata`/`fake-internal` com **zero** requisições recebidas ao fim da suíte.

**Q4: e2e e checagem de vazamento** (depende de W4 e P3)
- Playwright Test: signup → confirmar → criar projeto (`fake-public`) → run scan → ver screenshot e status → cancelar um segundo scan.
- Checagens:
  - nenhuma variável secreta em `apps/web/.next/static` (grep por `sb_secret_`, `service_role`, `SUPABASE_SECRET_KEY`);
  - nenhuma variável `NEXT_PUBLIC_*` com nome sensível;
  - logs do orchestrator e do proxy sem tokens, cookies ou query strings.
- Aceite: suíte verde. O relatório final da semana lista o que passou, o que falhou e as limitações.

### Helena (revisão)
- Revisar B1 (bloqueante), W2+W3 (bloqueante, com Q3 verde) e W4.
- Merge final na `main` só com Q2, Q3 e Q4 verdes.
- Executores com dúvida perguntam antes de mudar o desenho de rede, o RLS ou as políticas de URL.

---

## 7. Decisões do dono

**Todas decididas em 14/12:** o dono aprovou D2 a D8 exatamente como recomendado abaixo, e D1 foi resolvida com a instalação do Docker. A coluna "Recomendação" passa a valer como decisão.

| # | Decisão | Opções | Decisão (recomendação aprovada) |
|---|---|---|---|
| **D1** | Runtime Docker neste Mac | Docker Desktop · Colima · OrbStack | ✓ **Resolvida:** Docker instalado pelo dono (daemon 29.10.1, Compose v5.8.1) |
| D2 | Projeto Supabase | Só local na semana 1 · criar projeto na nuvem agora | **Local (CLI) na semana 1.** Criar projetos na nuvem (dev e prod, plano Free, região `us-east-1` pelo público internacional) só antes do beta da semana 4 |
| D3 | Fila | Postgres `SKIP LOCKED` (desenhada acima) · Supabase Queues/pgmq · Redis/BullMQ · Inngest/Trigger.dev | **Postgres `SKIP LOCKED`**: zero infra nova, transacional com o resto, testável local. Reavaliar acima de ~5 workers simultâneos |
| D4 | Hospedagem do worker (decidir até a semana 3; exige conta paga) | VM com Docker compose + firewall do host · PaaS de containers (Fly, Railway, Render) | **VM pequena com Docker compose** (ex.: Hetzner ou DigitalOcean): reproduz exatamente as redes internas e o firewall da seção 5. Em PaaS, o isolamento de rede é mais difícil de provar |
| D5 | Aceitar `http://`? | Só HTTPS · HTTP e HTTPS (portas padrão) | **Aceitar os dois, só portas 80/443**, com aviso na UI para HTTP. Muitos apps de staging ainda redirecionam via HTTP |
| D6 | Repositório remoto | Só git local · GitHub privado | **GitHub privado** antes da semana 2, para os reviews virarem PRs. Até lá, tudo local (sem push) |
| D7 | Identificação do bot | User-Agent padrão do Chromium · acrescentar `DinoBot/0.1` | **Acrescentar `DinoBot/0.1`**: transparência com os donos dos sites e facilidade de liberar em WAFs |
| D8 | Retenção de evidências (implementada na semana 4) | 7 · 30 · 90 dias | **30 dias** para screenshots. Sem traces até existir redação |

Ainda em aberto com o dono, mas sem travar a semana 1: o e-mail transacional de produção (SMTP para confirmação de conta) e o texto final da declaração de autorização `v1` (jurídico/produto).

---

## 7.1 Esclarecimentos do W1 (perguntas do Caio, 14/12)

Valem para `packages/shared` e para a matriz Q1.

1. **HTTP:** `parseTargetUrl(input, { allowHttp })`. O default **da função** é `false` (falha fechada). Web e worker não passam o valor solto: ambos importam uma única constante `TARGET_URL_POLICY` de `@dino/shared`, hoje com `allowHttp: true` (recomendação do D5). Se o dono decidir só HTTPS, muda uma linha.
2. **Porta:** a porta padrão removida pelo WHATWG é aceita (`https://x.com:443` e `http://x.com:80`). Qualquer porta explícita restante é rejeitada (`:8443`, `http://x.com:443`, `:0`).
3. **Ponto final e IDN:** remover **um** ponto final (`example.com.` → `example.com`). Dois ou mais (`x.com..`) → rejeitar. Todas as checagens de nome (bloqueios, "precisa ter ponto") rodam **depois** da normalização: `localhost.` continua bloqueado. IDN: aceitar o punycode devolvido pelo `URL` e checar os bloqueios sobre ele. Sem validação de TLD pela lista pública; o proxy decide pelo IP.
4. **IP:** allowlist explícita, sem depender só de `range()`.
   - **IPv6:** permitido só `2000::/3`, negando `2001::/23` inteiro (Teredo, ORCHID e outros blocos de protocolo), `2001:db8::/32`, `3fff::/20` (documentação, RFC 9637) e `2002::/16`. IPv4-mapeado (`::ffff:a.b.c.d`) é convertido e checado como IPv4; a detecção segue a 7.4-2, porque o `ipaddr.js` também chama `::8.8.8.8` de mapeado. IPv4-compatível e NAT64 ficam fora de `2000::/3` e são negados.
   - **IPv4:** tabela explícita com todos os blocos da seção 5.2, mais `192.0.0.0/24`, `192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24`, `192.88.99.0/24`, `240.0.0.0/4` e `255.255.255.255`. Um teste unitário por bloco.
5. **dns-check:** `resolveAndCheck(host, { resolver, timeoutMs = 3000 })` → `{ ok: true, addresses } | { ok: false, reason: 'dns_failed' | 'dns_timeout' | 'blocked_ip' | 'no_addresses' }`.
   - O resolver padrão é `dns.lookup(host, { all: true, verbatim: true })`, o mesmo que o proxy em Node usará, para ver os mesmos IPs.
   - Basta **um** IP não público para dar `blocked_ip`.
   - Com resolvers separados por família: sem AAAA (ENODATA/ENOTFOUND) é lista vazia e não erro; AAAA com timeout/SERVFAIL e A válido conta como sucesso (camadas 1 e 2 são UX; o proxy é a autoridade).
   - `addresses` é devolvido para o proxy conectar no IP validado.
6. **sanitize:** as assinaturas `redactUrl`, `redactText` e `redactEvidence` estão aprovadas. Além disso:
   - (a) `redactUrl` nunca lança exceção: URL inválida vira `[invalid-url]`. Os padrões de token também valem para segmentos do **path** (`/reset/eyJ…`).
   - (b) `redactText` encontra URLs dentro do texto (mensagens de console) e aplica `redactUrl` nelas. `maxLength` tem default de 2000 como rede de segurança.
   - (c) `redactEvidence` devolve uma cópia (não muta o original), tem profundidade máxima de 8 e troca por `[redacted]` o valor de chaves cujo nome casa com `/token|secret|password|passwd|cookie|authorization|session|api[-_]?key/i`.
   - Os limites de coleta (50 itens, 500 caracteres) ficam no `collect.ts` (W4).

## 7.2 Decisões do review da P1 (14/12)

**(a) `cacheComponents` + `partialPrefetching`: manter ligados.** É o padrão do Next 16.5 e vira obrigatório na próxima major; desligar agora seria retrabalho. Os dados já são dinâmicos por padrão. Regras para a P2 em diante:
- **Proibido `"use cache"` e `"use cache: remote"`** em qualquer código que leia sessão, cookies ou dados do Supabase: o resultado pode ser servido a outro usuário. Se for preciso cache por usuário, usar `"use cache: private"`, só com revisão da Helena.
- Páginas do grupo `(app)` leem `cookies()` dentro de `<Suspense>` (exigência do Cache Components).
- A checagem de sessão não fica só no layout: o redirect acontece no `src/proxy.ts`. No Next 16, `middleware.ts` foi renomeado para `proxy.ts`; usar `proxy.ts`, não o nome antigo. Cada leitura de dados confia no RLS.
- Logout faz navegação completa (`window.location.assign('/login')`), não `router.push`. O router do cliente guarda shells com dados da sessão.

**(b) Formulários: sem `react-hook-form`.** Usar Server Actions + `useActionState` + os componentes `field` do shadcn, com validação no servidor pelos schemas zod de `@dino/shared/schemas`. No cliente, só atributos HTML (`required`, `type="email"`, `minLength`). O `zod` entra como dependência de `packages/shared` (e de `apps/web`, se precisar dos tipos) **na primeira tarefa que precisar dele** (P2 ou B2), com uma única versão no workspace.

**(c) Avisos de peer deps do ESLint 10 e `allowBuilds` com `sharp: false`: aceitos.**
- O lint está funcional: verificado que `react-hooks/rules-of-hooks`, `@next/next/no-img-element` e `jsx-a11y/alt-text` disparam.
- O `sharp` carrega pelo binário pré-compilado (`@img/sharp-darwin-arm64`), sem script de build.
- Manter os scripts de build bloqueados por padrão. Liberar algum exige justificativa no PR.

**Ajustes não bloqueantes (entram na próxima tarefa de cada um):**
- Pedro (P2): `@types/node` da web de `^20` para `^22`; adicionar Vitest em `apps/web` (script `test`); dependência `server-only`.
- Caio (W1): regra ESLint `no-restricted-imports` em `packages/shared/src/**`, exceto `src/server/**`, bloqueando `node:*`, `dns`, `net`, `fs`, `http` e `https`. O tsconfig do shared tem tipos de Node, então só o lint pega um import indevido no ponto de entrada do browser.

## 7.3 Decisões do review da B1 (14/12)

B1 aprovada e mergeada. As migrations são idênticas ao plano (50 de 50 comandos), `db reset` roda limpo e os 21 testes pgTAP passam.

1. **Config da CLI:** a CLI 3.x usa `supabase/config.jsonc` (a estrutura da seção 1 já foi atualizada).
2. **Serviços locais desligados** (realtime, analytics, edge, vector, S3), **senha mínima de 8** e **confirmação de e-mail via Mailpit:** aprovados. O realtime volta na semana 3, se a tela de progresso trocar o polling por assinatura.
3. **`auto_expose_new_tables`: `false`.** Hoje o `service_role` recebe até `TRUNCATE` e `TRIGGER` pelos privilégios padrão. Com `false`, toda permissão passa a ser explícita em migration, inclusive a do `service_role`, e o banco local se comporta igual em qualquer ambiente. Isso vira a tarefa **B1.1**, abaixo.
4. `docs/planos/fixtures/` é da Q1 e fica fora da B1.

**B1.1 (Júlia; antes da W4, que é a primeira a usar o `service_role`):**
- `config.jsonc`: `"auto_expose_new_tables": false`.
- Nova migration `20261215000500_service_role_grants.sql`: `revoke all` do `service_role` nas 6 tabelas de `public`, e `grant select, insert, update, delete` explícito. Sem `truncate`, `trigger` e `references`.
- `config.jsonc` → auth: `site_url` igual a `NEXT_PUBLIC_SITE_URL` (`http://localhost:3000`) e `additional_redirect_urls` com `http://localhost:3000/auth/callback` e `http://127.0.0.1:3000/auth/callback`. Hoje está `http://127.0.0.1:3000` e o redirect está como `https`, o que quebra o link de confirmação da P2.
- Aceite:
  - `db reset` limpo e pgTAP verde;
  - novos testes: `service_role` insere em `test_cases` e não executa `truncate`;
  - uma tabela criada sem grants não fica acessível a `authenticated`;
  - `pnpm db:types` sem diferença.

**Processo (vale para todos):** o diretório do repositório é compartilhado entre agentes. Um `git checkout` de um agente muda a branch de todos. Isso já fez um commit de docs cair numa branch de feature. A partir de agora, cada executor trabalha num **worktree próprio**: `git worktree add ../Dino-wt/<branch> -b <branch>`. A pasta principal fica sempre na `main` e só a Helena faz merge nela.

## 7.4 Decisões do review da Q1 (matriz SSRF, 14/12)

Q1 aprovada: `docs/planos/semana-1-matriz-ssrf.md` + `docs/planos/fixtures/ssrf-unit.json` (397 casos de unidade, 163 de integração, 193 de RLS). Os 57 casos `proposed` ficam **todos aceitos** (viram obrigatórios no W1). O `pending` (SSRF-U-206) vira ativo pela decisão 2. A **fixture manda**: o aceite do W1 é 397/397 verdes, com `strictReason` ligado.

1. **Texto bruto antes do `URL` (D-1, armadilha 4).** Ordem em `parseTargetUrl`:
   1. não string → `invalid_url`;
   2. `trim()`; vazio ou mais de 2048 → `invalid_url` / `url_too_long`;
   3. qualquer caractere `\u0000- `, `\u007f` ou `\` → `invalid_url` (pega `\n`, `\t`, CRLF, `https:\\x` e `example.com\@127.0.0.1`);
   4. exigir `^https?://[^/]` sem diferenciar maiúsculas → senão `invalid_url` (pega `https:x`, `https:/x`, `https:///x` e `example.com`);
   5. `new URL`, e daí as regras da 5.2 e da 7.1;
   6. rótulos de 1 a 63 caracteres e nome com no máximo 253, depois de remover um ponto final → senão `hostname_invalid`.
   - O CHECK de `projects.base_url` no banco passa a rejeitar `\`, espaço e controle também (B1.2), para o banco e a camada 1 não divergirem.
2. **`classifyIp` (D-2, D-13, D-14, armadilhas 1 a 3).** Nunca lança; tudo que não for reconhecido é negado.
   - **IPv4 só canônico:** `^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$`. Nega `127.1`, `1.2.3`, `0x7f.1`, `2130706433`, `08.8.8.8`, `256.1.1.1`, espaço, `/32`, `:80`.
   - **IPv6:** sem colchetes, sem zona (`%eth0`), validado por parser estrito. Se o texto tiver ponto, só vale o formato `::ffff:a.b.c.d` ou `0:0:0:0:0:ffff:a.b.c.d` (sem diferenciar maiúsculas), com IPv4 canônico; qualquer outro sufixo com ponto (`::8.8.8.8`, `64:ff9b::8.8.8.8`) é **negado**. Motivo: o `ipaddr.js` reescreve `::a.b.c.d` como mapeado.
   - **Mapeado** = bytes 0 a 9 zerados e bytes 10 e 11 em `0xff`, decidido sobre os 16 bytes. Só aí converte e checa como IPv4.
   - **Permitido:** dentro de `2000::/3` e fora da lista negada da 7.1-4. Nada de `range()` como critério de permissão: ele só pode servir de rótulo em log.
   - **IPv4 negado, acréscimo:** `168.63.129.16/32` (WireServer da Azure). Custa zero e evita surpresa se o worker for para a Azure (D4).
3. **Loopback do Chromium (D-4, crítico).** Três defesas, todas obrigatórias no W3:
   - `proxy.bypass: '<-loopback>'` no `launchServer`. Assim `127.0.0.1`, `localhost` e `[::1]` também passam pelo proxy, que nega. O Caio confere nos argumentos do Chromium se a lista final de bypass tem `<-loopback>` (o Playwright pode já incluir; o teste é o que vale).
   - `launchServer` escuta **só no IP do container na rede `control`**, nunca em `0.0.0.0` ou loopback. `wsPath` vem de `BROWSER_WS_PATH`, aleatório, com 32 bytes ou mais, gerado no setup local e compartilhado só entre `browser` e `orchestrator`. É credencial do próprio browser, não chave de terceiro.
   - `--force-webrtc-ip-handling-policy=disable_non_proxied_udp`, para o WebRTC não sair por UDP fora do proxy.
   - Aceite: SSRF-I-111 (página não alcança `BROWSER_SERVER_PORT` por `127.0.0.1`, `localhost`, `[::1]` nem pelo IP de `control`), SSRF-I-107 e SSRF-I-127. Se alguma das três não for possível, **parar e escalar**.
4. **Sinal de negação do proxy (D-5).** O Chromium mostra um CONNECT negado como `ERR_TUNNEL_CONNECTION_FAILED`, igual a qualquer falha de túnel. Então quem afirma a política é o proxy, não o erro do browser.
   - **Registro de negação:** a cada negação, o proxy grava uma linha JSON `{ ts, host, port, reason }`, **sem path nem query**, em `denials.jsonl` num volume nomeado `egress-events`. O proxy monta o volume com escrita; o `orchestrator`, só leitura; o `browser`, nunca. Smokescreen: adaptar a saída JSON de negação no entrypoint; fallback Node: escrever direto.
   - **HTTP absoluto (:80):** a negação responde `403` com `X-Dino-Egress-Deny: <reason>` e corpo fixo curto. O proxy **remove** qualquer `X-Dino-Egress-*` vindo do alvo. Sem isso, o 403 do proxy viraria `failed` "do app".
   - **Orchestrator:** marca `blocked_by_policy` **só** se achar no registro uma negação para o host (e porta) do salto que falhou, dentro da janela do scan. Com concorrência 1 por worker e por proxy (semana 1), host + janela não é ambíguo. Sem registro: `inconclusive` com o motivo em `observed`, **sem** a flag. Nunca supor.
   - Concorrência maior: identificar a execução por credencial de proxy por contexto (já está na seção 8, semana 4).
5. **Subrecurso negado numa página 200 (D-7).** O test_case continua `passed`. O item entra em `failed_requests` com `blocked_by_policy: true` (pelo mesmo registro do item 4), e `summary.blocked_requests` conta quantos. A flag `evidence.blocked_by_policy` no topo fica só para quando o **documento principal** foi negado.
6. **Lab (D-3, D-6).**
   - Nomes do lab em `*.dino-lab.test` (`.test` é reservado e nunca resolve fora). `fake-public` em http :80 está ok com D5.
   - `EGRESS_TEST_ALLOW_CIDR` (só com `DINO_ENV=test`): o proxy **não sobe** se o CIDR for mais largo que `/24` (IPv4) ou `/120` (IPv6), ou se cruzar faixa sempre negada (`0/8`, `127/8`, `169.254/16`, `100.64/10`, `224/4`, `240/4`, `::1`, `fe80::/10`, `fd00:ec2::/32`). SSRF-I-136 deixa de ser `pending`.
7. **Sanitize (D-10, D-11).** `redactEvidence` passa **todo** valor string pelo `redactText` (que já aplica `redactUrl` às URLs dentro do texto), em qualquer chave. As chaves sensíveis da 7.1-6c continuam trocando o valor inteiro por `[redacted]`. Ordem: redigir primeiro, truncar depois. Os literais `[redacted]` e `[invalid-url]` ficam fixos.
8. **DNS (D-12).** Confirmado: NXDOMAIN nas duas famílias → `dns_failed`; nome existe sem A nem AAAA → `no_addresses`; resolver que lança → `dns_failed`; A com erro e AAAA interno → `blocked_ip`.
9. **`reason` de `parseTargetUrl` (D-15).** O enum da seção 1.1 da matriz vira contrato: `invalid_url`, `url_too_long`, `scheme_not_allowed`, `userinfo_not_allowed`, `port_not_allowed`, `ip_literal_not_allowed`, `hostname_blocked`, `hostname_invalid`. Fica exportado de `@dino/shared` como tipo.
10. **Caracterizações do banco (D-8, D-9).**
    - O limite diário conta scans `cancelled` e `failed`: **correto** (o limite é de custo e abuso). A precedência `daily_scan_limit` antes de `scan_already_active` fica como está. **Alterado na 7.9-1:** falha por culpa do Dino deixa de contar.
    - **B1.2 (Júlia, pequena, depois do merge da B1.1):**
      - `cancel_scan` não reescreve o pedido: `cancel_requested_at = coalesce(cancel_requested_at, now())`;
      - `claim_next_scan` e `extend_scan_lease` rejeitam `p_lease_seconds` nulo ou fora de 10 a 900 (`22023`). Hoje `NULL` deixa `lease_expires_at` nulo e o scan nunca volta para a fila;
      - CHECK de `base_url` rejeita `\`, espaço e controle (item 1);
      - `revoke execute on function public.set_updated_at() from public, anon, authenticated` (higiene);
      - `alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role` (hoje sequências novas nascem com `UPDATE`, ou seja `setval`, para `anon`; ainda não há sequência em `public`, ver 7.5);
      - o teste de fumaça da B1 conta só os usuários do próprio teste (filtrar pelos ids), sem supor banco vazio (ver 7.5);
      - pgTAP para cada item. Os casos RLS-038, RLS-094 e RLS-107 deixam de ser caracterização.
    - **Storage:** URL assinada é link portador de 300 s, por desenho. O bucket só aceita `image/png`, `image/jpeg` e `application/json`, o worker sempre envia `contentType` explícito, e a web só exibe screenshot em `<img>`, nunca em `iframe` ou link direto. A Q2 registra se a resposta assinada traz `nosniff`. Se não trouxer, vira risco na seção 8, sem bloquear a semana 1.

## 7.5 Decisões do review da B1.1 e regra do banco local (14/12)

B1.1 aprovada e mergeada. Os 13 testes novos passam. No banco compartilhado, 33 de 34 passam: o único que falha é o 1º da B1 ("2 profiles"), porque já havia um usuário criado à mão no banco local. É fragilidade do teste, não regressão; a correção entrou na B1.2.

1. **`alter default privileges in schema public revoke all on tables from anon, authenticated, service_role`: aprovado.** Vale para tabelas criadas pelo `postgres`, que é quem roda as migrations. Toda tabela nova nasce sem acesso e o grant fica explícito na própria migration. Conferido em `pg_default_acl`: `postgres|r` só com `postgres`.
2. **Functions:** ficam como estão. O padrão do `postgres` em `public` já tira o `EXECUTE` de `PUBLIC`, e cada RPC tem grant explícito. A exceção é `set_updated_at`, criada antes desse padrão, e ela entrou na B1.2.
3. **Sequences:** hoje não há nenhuma em `public` (as PKs são `uuid`), mas o padrão ainda dá `UPDATE` (`setval`) a `anon`, `authenticated` e `service_role` em sequências novas. A revogação entrou na B1.2.
4. **Padrão do `supabase_admin`** (dá tudo a `anon`, `authenticated` e `service_role`): não é nosso e não muda. Só afeta objeto criado pela plataforma. Regra: nenhuma migration nossa roda como `supabase_admin`.

**Regra do banco local (vale para todos).** Existe uma única stack Supabase local, e um `db:reset` apaga o banco de todo mundo.
- `pnpm db:test` pode rodar a qualquer hora: cada arquivo roda em `begin … rollback` e não deixa rastro. Por isso **nenhum teste pode supor banco vazio**: conte só as linhas com os ids do próprio teste.
- `pnpm db:reset` só a Júlia (back) ou a Helena (review), e **com aviso antes** pelo Fernando, que avisa quem estiver usando a stack (hoje Pedro na P2 e Beatriz na Q2). Ninguém mais dá reset. Quem precisar de estado limpo pede ao Fernando.
- A stack roda as migrations da `main`. Migration de branch em teste é aplicada com aviso, e depois do review o banco volta para a `main` com um reset avisado.
- Dados criados à mão (cadastro de teste da P2, por exemplo) são descartáveis e usam e-mail `@example.test`. Ninguém conta com eles depois de um reset.
- A Q2 não espera: os testes da Beatriz rodam por `db:test` (transação) e podem começar já. Os 3 casos que a B1.2 muda (RLS-038, RLS-094 e RLS-107) entram depois do merge dela.

## 7.6 Decisões do review da W1 (14/12, devolvida)

A W1 volta para o Caio. O `pnpm check` está verde (452 testes) e o fuzz de IPv6 contra o parser WHATWG deu zero liberação insegura, mas há um bloqueio de segurança:

1. **Bloqueio: ReDoS em `redactUrl`.** `redactUrl("https://x.com/" + "eyJ".repeat(70000))` levou cerca de 17 s. A regex de JWT fica quadrática num segmento de path enorme, e `redactUrl` não limita a entrada. Uma página atacante gera URLs assim (requisições e redirects) e trava o event loop do orchestrator, inclusive o heartbeat do lease. Correção pedida:
   - limitar a entrada de `redactUrl` (acima de 16 KB vira `[invalid-url]`);
   - segmento de path, chave ou valor de query com mais de 256 caracteres é redigido inteiro, sem passar pelas regexes;
   - `\b` antes de `eyJ` na regex de JWT;
   - `redactText` limita `maxLength` internamente (no máximo 10000), mesmo que o chamador peça mais;
   - teste de regressão com tempo máximo (entrada de 200 KB em menos de 100 ms). A Beatriz acrescenta os casos na fixture a partir de SSRF-U-398.
2. **`bigint` em `redactEvidence`:** hoje passa sem mudança e quebra o `JSON.stringify` da evidência. Vira string.
3. **Heurística base64/hex (`looksLikeOpaqueToken`): aprovada.** Redigir hash de asset a mais é aceitável. Token só com letras escapa, risco baixo e registrado.
4. **Profundidade 8 com `[truncated]` e `[circular]`: aprovada.**
5. **`defaultResolver` com `dns.lookup`: aprovado.** Conferido com DNS real (nome público com A e AAAA, `.invalid` dá `dns_failed`, `localhost` dá `blocked_ip`). Ressalva para a B2: `dns.lookup` usa o threadpool do libuv (4 threads por padrão). Por isso o `POST /api/projects` confere sessão e rate limit **antes** de chamar o DNS. Trocar por `dns.Resolver` (c-ares) fica como evolução.

W2, W3 e B2 esperam a W1 voltar aprovada.

**Segunda rodada (14/12): aprovada.** Merge na main com as correções do item 1.
- **Desvio aceito:** o JWT usa lookbehind `(?<![A-Za-z0-9_-])` em vez de `\b`. Com `\b`, uma corrida `eyJ-eyJ-…` ainda abre uma tentativa em cada `-` e fica quadrática dentro do limite de trabalho. O lookbehind só começa no início de uma corrida.
- **Custo residual registrado:** um JWT colado depois de letra, dígito, `_` ou `-` (por exemplo `x-eyJ…`) não casa como JWT. Ainda assim, com um JWT de tamanho real os três pedaços caem na regra de token opaco e saem `[redacted]` (caso SSRF-U-418, validado pela Beatriz). Só um JWT com cada pedaço abaixo de cerca de 20 caracteres passaria sem redação, e isso não ocorre com token real. O risco é baixo e fica registrado.
- **Conferido:** o caso antigo caiu de cerca de 17 s para 0,03 ms. Nenhuma entrada adversarial passou de 1 ms em `redactUrl` e `redactText`, e 200 strings de 30 KB em `redactEvidence` levaram cerca de 15 ms. `bigint` vira string. `pnpm check` verde na main (476 testes no shared, 37 no web).

## 7.7 Decisões do review da P2 (14/12)

1. **`await io()` no `createClient` do servidor: aprovado.** `io` existe em `next/cache` no Next 16.5.1 e marca a leitura como dinâmica com `cacheComponents`.
2. **Destino da recuperação de senha em cookie `dino-auth-next` (httpOnly, `lax`, `path=/auth`, 15 min): aprovado.** O fluxo PKCE já exige o mesmo navegador, e o callback passa o valor por `safeNextPath` e apaga o cookie.
3. **Proteção dupla (`proxy.ts` com `getClaims` e `getUser` no layout): aprovada.** O RLS continua sendo a barreira final.
4. **Porta 3100 no dev:** o `site_url` e as URLs de redirect da B1.1 só cobrem a porta 3000. Com `NEXT_PUBLIC_SITE_URL` em 3100, o Supabase ignora o `emailRedirectTo` e manda o link do e-mail para a 3000 (outro app). Follow-up da Júlia: incluir `http://localhost:3100/auth/callback` e `http://127.0.0.1:3100/auth/callback` em `additional_redirect_urls`. Mudar config de auth exige reiniciar a stack (os dados ficam), com aviso pelo Fernando.
5. **Sem E2E automatizado: aceito na semana 1.** A Beatriz valida o fluxo de e-mail à mão (Mailpit). O E2E de auth entra na semana 2.
6. **Specs de auth da Marina:** a P2 usa os tokens padrão. O ajuste visual vem quando as specs chegarem.
7. **Achado da validação manual (Beatriz, baixo):** um novo pedido de recuperação no mesmo navegador sobrescreve o `code_verifier` do PKCE e invalida o link pendente (o callback mostra `link_expired`). É assim que o PKCE funciona (um verificador por navegador). Não é falha de segurança e **não muda código**. Decisão: uma linha de UX no backlog do Pedro. A tela de `link_expired` explica "o link expirou ou um pedido mais novo foi feito neste navegador; use o e-mail mais recente ou peça de novo".

Conferido na `main` depois do merge: `pnpm check` verde (37 testes do web, 10 do shared), build do web ok, nenhum marcador de chave secreta no bundle do cliente.

## 7.8 Decisões do review da B2 (14/12)

A B2 foi aprovada e entrou na main. O contrato está em `docs/api.md` e os tipos em `@dino/shared` (`api.ts`).

1. **Rate limit em memória, por processo: aprovado só enquanto houver uma instância e nenhum usuário externo.** Antes do beta, a troca por um contador no banco é **item obrigatório do checklist de deploy**, e não fica para a semana 4: com mais de uma instância, o limite efetivo se multiplica, e ele protege o threadpool do DNS.
2. **Testes de rota com client falso: aceitos.** Eles provam ordem, códigos e o que não vaza. A prova de RLS fica no pgTAP (Q2) e na validação manual com 2 usuários. Na semana 2 entram testes de integração das rotas contra a stack local, com 2 usuários.
3. **Follow-ups (não bloqueiam):**
   - `readJsonBody` lê o corpo inteiro antes de checar o teto quando não há `content-length` (envio em partes). Ler em stream e parar em 16 KB (Júlia).
   - `GET /api/scans/[id]` devolve `error_message`. O worker (W4) só grava ali texto montado a partir de códigos estáveis, nunca a mensagem crua de uma exceção (Caio).
   - `api.ts` do shared importa tipos de `./server/dns-check`. Só `import type` é permitido nesse sentido.

Conferido na main depois do merge: `pnpm check` verde (497 testes no shared, 98 no web), build ok, nenhum marcador de chave secreta no bundle. Sem sessão, `next start` respondeu 401 `{"error":{"code":"unauthenticated"}}` com `Cache-Control: private, no-store` em `POST /api/projects`, `GET /api/scans/[id]` e `POST /api/scans/[id]/cancel`.

## 7.9 Decisões de produto do Fernando aplicadas ao plano (14/12)

1. **O limite diário não conta falha por culpa do Dino** (B1.3, Júlia, migration pequena depois da B2). A spec separa "o app falhou" de "o Dino não conseguiu testar".
   - O limite de 10 por 24 h deixa de contar scans `failed` com `error_code` em `internal_error`, `timeout` ou `worker_lost`. Continuam contando `cancelled`, `completed` e `failed` com `target_blocked` ou `invalid_target`, porque o alvo é do usuário.
   - **Teto de abuso (segurança, não corta por prazo):** uma página hostil pode provocar `timeout` ou derrubar o browser de propósito e, assim, ganhar scans infinitos. Por isso vale também um teto de **30 scans por 24 h que conta tudo**, com o mesmo erro `daily_scan_limit`. A regra de uma execução ativa por usuário continua.
   - `error_code` só é gravado pelo worker (service role). O usuário não tem `UPDATE` em `scans` e não consegue forjar a isenção. Isso fica provado em pgTAP.
   - Mudança via `create or replace function public.request_scan` (os grants ficam). Testes pgTAP:
     - 10 falhas do Dino não bloqueiam;
     - 10 `target_blocked` bloqueiam;
     - 10 `cancelled` bloqueiam;
     - a 31ª tentativa bloqueia mesmo com só falhas do Dino;
     - `authenticated` não consegue `update scans set error_code`.
   - A Beatriz ajusta os casos de limite na matriz de RLS.
2. **Contrato das linhas de console e rede** (escopo do Caio na W3/W4). Os tipos e o schema zod ficam em `packages/shared/src/evidence.ts`, seguro para o browser. O worker valida com o schema antes de gravar, e a P3 lê os mesmos tipos. Todo texto passa por `redactText` e toda URL por `redactUrl` antes de entrar. Nunca entram headers, cookies nem corpos. Campo desconhecido é `null` (a UI mostra "—"). `at_ms` são milissegundos inteiros desde o início da navegação.
   - `console[]` (máx. 50): `{ level: 'error' | 'warning', text (≤ 500), source_url | null, line | null, column | null, at_ms }`.
   - `page_errors[]` (máx. 20): `{ name (≤ 100) | null, message (≤ 500), at_ms }`. Sem stack trace.
   - `failed_requests[]` (máx. 50): `{ method, url, resource_type | null, failure (≤ 200, ex.: `net::ERR_NAME_NOT_RESOLVED`), blocked_by_policy: boolean, at_ms }`.
   - `error_responses[]` (máx. 50, status ≥ 400): `{ method, url, resource_type | null, status, at_ms }`.
   - `truncated: { console, page_errors, failed_requests, error_responses }` (booleanos). A UI mostra "Showing the first {n}. There may be more." pela flag, não por comparar com o limite.
   - A aba Network da spec 06 junta `failed_requests` e `error_responses` em ordem de `at_ms`.
   - `error_message` do scan (7.8-3) segue a mesma regra: só texto montado a partir de códigos estáveis.
3. **Ordem do Pedro depois da B2:** 00-fundação → 01-auth (só visual) → **P3** → 02-landing. A P3 é o caminho crítico do primeiro scan de ponta a ponta (W2, W3 e W4 chegam nela) e do E2E da Beatriz. A landing não bloqueia ninguém. A P3 já usa os componentes da 00-fundação e as specs 03 a 06 da Marina, sem esperar a semana 3. Console e rede seguem o contrato do item 2 e mostram "—" no que faltar.

## 7.10 Review da B1.3 e do `readJsonBody` (14/12)

Ambos foram aprovados e estão na main. A migration `20261215000700` foi aplicada na stack compartilhada com `migration up`, sem reset, e o `db:test` deu 82/82.
- **B1.3:**
  - o `coalesce` dentro do `not (...)` está correto: sem ele, `failed` com `error_code` nulo ficaria isento por causa do NULL;
  - `security definer` com `search_path = ''`;
  - `create or replace` mantém grants e dono;
  - `daily_scan_limit` continua antes de `scan_already_active`.
- **`readJsonBody`:** conta bytes, para em 16 KB e cancela o stream, mesmo sem `content-length`.

**Brecha encontrada no review (anterior à B1.3), B1.4 obrigatória antes do beta:** o usuário tem `DELETE` em `projects`, e o delete cascateia para `scans`. Apagar o projeto zera a contagem do limite diário **e** do teto de 30. Isso foi provado numa transação com rollback: com 30 scans, `request_scan` dá `daily_scan_limit`; depois de apagar o projeto e criar outro, o scan passa. Dá para fazer pela API REST do Supabase com a sessão do usuário, sem rota nossa.

**B1.4 (Júlia):** um registro de uso que não depende de `scans`.
- Tabela `public.scan_usage`:
  - `scan_id uuid primary key`;
  - `user_id uuid not null references auth.users on delete cascade`;
  - `created_at timestamptz not null default now()`;
  - `dino_fault boolean not null default false`;
  - índice `(user_id, created_at)`;
  - **sem FK para `scans`**.
- RLS ligado e nenhum grant para `anon`, `authenticated` ou `service_role`. Só as funções `security definer` mexem nela.
- `request_scan` insere a linha na mesma transação do scan e conta pelo registro: total ≥ 30, ou ≥ 10 sem `dino_fault`.
- Um trigger `security definer` em `scans` (`after update of status, error_code`) marca `dino_fault = true` quando o scan fica `failed` com `internal_error`, `timeout` ou `worker_lost`. Isso cobre o worker e a faxina de lease sem mudar o worker.
- Linhas com mais de 48 h podem ser apagadas pela rotina de retenção (D8).
- pgTAP:
  - apagar o projeto não zera os limites;
  - o trigger marca `dino_fault`;
  - `target_blocked` não isenta;
  - `authenticated` não lê nem escreve em `scan_usage`.

**Resultado:** a B1.4 está na main (`2d247f8`) e aplicada com `migration up`. db:test deu 104/104, e o `db:types` não mudou nada.
- **Desvio aceito:** a linha de uso é criada por trigger `after insert` em `scans`, não dentro do `request_scan`. Assim nenhum caminho cria scan sem registro.
- **Retenção (D8):** o `service_role` não tem grant em `scan_usage`. A limpeza deve ser uma função `security definer` com execute só para o `service_role`, nunca um grant direto na tabela.

## 7.11 Review da W2 (egress-proxy) e decisão sobre o Smokescreen (14/12)

**Decisão:** aceito o proxy em Node **sem** o spike do Smokescreen, como cumprimento da 7.1 e da W2. Motivo: o proxy usa a **mesma** política de `@dino/shared` (`classifyIp`, `isBlockedHostname`, `resolveAndCheck`), coberta pelos 418 casos da matriz. Com o Smokescreen, a lista de IPs negados viraria uma segunda fonte de verdade (e as regras de NAT64, IPv4 mapeado, WireServer etc. teriam de ser reescritas em outro formato). O custo é que o código de rede passa a ser nosso: todo PR em `infra/egress-proxy` exige review da Tech Lead e a smoke do laboratório verde.

**Review:** aprovado; merge na main em `f673ada`.
- Conecta só nos IPs já conferidos (`createConnection` devolve o socket aberto) e não há segunda resolução; o teste de rebinding do laboratório confirma.
- A porta é negada antes do DNS.
- Nome sem ponto, literal numérico não canônico e userinfo são negados.
- `X-Dino-Egress-*` vindo do alvo é removido, e `Host` é reescrito.
- O registro de negações tem só `ts`, `host`, `port` e `reason`, com o host restrito a um conjunto de caracteres seguro.
- `EGRESS_TEST_ALLOW_CIDR` fora de `test` não sobe (conferido na imagem).
- O CIDR do laboratório é recusado se for mais largo que /24 ou /120 ou se tocar faixa sempre negada.
- **A mudança no shared não abre brecha na web:** `isAddressAllowed` é opcional, o padrão continua `classifyIp(...).allowed`, e a única chamada da web (`app/api/projects/route.ts`) não passa a opção.
- Verificação no merge com a main atual: shared 500, web 105, egress-proxy 154; smoke do laboratório 32/32 (1 caso online pulado).

**Follow-ups do Caio (não bloqueiam a W3; ficam antes do beta):**
1. Remover também os cabeçalhos listados no valor de `Connection` (RFC 9110 §7.6.1), na ida e na volta.
2. Trocar o texto de status do 504 para "Gateway Timeout" (hoje sai "Bad Gateway").
3. Pôr um teto de tamanho ou rotação no `denials.jsonl`: hoje ele só cresce. O orchestrator só precisa da janela do scan.

## 7.12 Cadastro no beta fechado: lista de emails permitidos (14/12)

**Problema** (observação da Beatriz): o limite diário vale por conta. Uma conta nova começa zerada, então a defesa contra abuso fica no cadastro.

**Decisão:**
1. **Beta fechado = cadastro só para emails da lista** (tarefa **B1.5**, Júlia). Isso é obrigatório antes do primeiro usuário externo. Ficam iguais a tela de cadastro, a confirmação de email e o fluxo atual. Escolhi a lista em vez de desligar o signup e mandar convites do Supabase porque o fluxo de convite exige uma tela nova de "definir senha" e outro tipo de link no `/auth/callback`; a lista não exige nada disso.
2. **Confirmação de email obrigatória:** já está assim no local (`auth.email.enable_confirmations: true`). No checklist da nuvem: conferir que está ligada.
3. **Rate limits do Supabase Auth na nuvem:**
   - `email_sent` baixo, o que já exige SMTP próprio (o SMTP padrão do Supabase não serve para usuários reais);
   - `sign_in_sign_ups` em no máximo 30 a cada 5 min por IP.
   Os valores finais ficam para o deploy.
4. **CAPTCHA (Turnstile):** obrigatório **antes do beta aberto**, quando a lista sair; não é preciso no beta fechado. Ele exige uma chave nova, que só entra com aprovação do dono via Fernando.

**B1.5 (Júlia), como fazer:** usar o gancho `before_user_created` do Supabase Auth, uma função Postgres que pode recusar a criação de um usuário.
- **Migration:**
  - Tabela `public.beta_allowlist`:
    - `id uuid primary key default gen_random_uuid()`;
    - `email text unique`, sempre em minúsculas (check `email = lower(btrim(email))`);
    - `domain text unique`, em minúsculas e sem `@`;
    - `note text`;
    - `created_at timestamptz not null default now()`;
    - check: exatamente um de `email` e `domain` preenchido.
    - RLS ligado, sem policy, `revoke all` de `public`, `anon`, `authenticated` e `service_role`. As linhas entram por SQL (editor do Supabase) pelo dono ou pelo Fernando.
  - Função `public.before_user_created_hook(event jsonb) returns jsonb`:
    - `security definer`, `set search_path = ''`, `stable`;
    - lê `event->'user'->>'email'`, aplica `lower(btrim(...))` e permite se o email estiver na lista ou se o domínio depois do `@` estiver na lista;
    - email nulo ou vazio é recusado (falha fechada);
    - recusa com `{"error": {"http_code": 403, "message": "signup_not_allowed"}}`; permite com `{}`;
    - `revoke execute` de `public`, `anon` e `authenticated`; `grant execute` só a `supabase_auth_admin`.
- **Config:** `auth.hook.before_user_created` ligado em `supabase/config.jsonc`, apontando para `pg-functions://postgres/public/before_user_created_hook`. **Conferir** se o gancho também roda na criação pelo admin API (usado pelos roteiros da QA) e registrar o resultado.
- **Local e QA:** o `seed.sql` insere só o domínio `example.test` (reservado, nunca recebe email). Assim os roteiros da QA continuam funcionando. Na nuvem a tabela começa vazia; **item do checklist:** nenhuma linha de domínio na nuvem, só emails.
- **Signup:** a action `signUp` mapeia a recusa do gancho para uma mensagem fixa ("Dino is in private beta. Ask us for an invite to sign up.", texto final com a Marina). Nunca mostrar o texto do servidor. Mapear pelo `status`/código do erro do Supabase, não pela mensagem.
- **Risco aceito:** a resposta revela se um email está na lista. É baixo no beta fechado e fica registrado.
- **pgTAP:**
  - email da lista passa, inclusive com maiúsculas e espaços;
  - domínio da lista passa; email e domínio fora da lista são recusados;
  - email nulo ou vazio é recusado;
  - `anon` e `authenticated` não executam a função nem leem a tabela;
  - a função é `security definer` com `search_path` vazio.
- **Teste da action:** a recusa mostra a mensagem fixa e não vaza o texto do servidor.
- Branch `feat/back-beta-allowlist`; regra 7.5 (sem `db:reset` na stack compartilhada; eu aplico com `migration up`).

**Resultado (14/12):** a B1.5 está na main (`2c57c1b`). Ordem de ativação na stack compartilhada:
1. `migration up` da 000900;
2. a linha do domínio `example.test` inserida à mão;
3. `supabase stop` + `start` sem reset, autorizado pelo Fernando; os dados ficaram.

db:test deu 138/138. Medido ao vivo depois do restart:
1. **Cadastro fora da lista** (`/auth/v1/signup`): `403` com `{"code":403,"error_code":"unknown","msg":"signup_not_allowed"}`. Portanto a action reconhece a recusa pelo **status 403**, já que o `code` chega como `unknown`. O mapeamento por `status === 403` está correto e deve ficar; o ramo do `code` não é usado hoje.
2. **Cadastro de `@example.test`:** `200`, usuário criado.
3. **Admin API** (`/auth/v1/admin/users`, service role) **não** passa pelo gancho: criou um usuário `@example.org`, fora da lista. Os roteiros da QA seguem válidos. Isso é aceitável, porque só quem tem a chave secreta cria usuários por ali. Ela nunca sai do servidor e não entra no web (no-secrets.test).

Os usuários de teste da medição foram apagados.

## 7.13 Lista de espera do beta fechado (B1.6) (14/12)

**Decisão do dono (via Fernando):** quem tenta se cadastrar sem convite pede acesso por uma **lista de espera dentro do Dino** (um campo de email). O dono aprova depois, colocando o email na `beta_allowlist`. O email de contato foi descartado: `BETA_CONTACT_EMAIL` sai do código. **Obrigatório antes do primeiro usuário externo.** Tarefa dividida em **B1.6** (Júlia, banco e servidor) e **P-waitlist** (Pedro, telas). Os textos são da Marina.

**Regras que não mudam por prazo:**
1. A resposta é **sempre igual** para qualquer email válido: novo, repetido, já na lista, já com conta ou com o teto atingido. Nada revela o que existe no banco.
2. Guardar **só email e data**. Nada de IP, user agent ou nome. O email nunca vai para log, URL nem mensagem de erro.
3. Ninguém lê a tabela pela API pública. A escrita passa só por uma função que não devolve nada.

**B1.6 (Júlia), como fazer:**
- **Migration** `..._waitlist_b1_6.sql`:
  - Tabela `public.waitlist`:
    - `id uuid primary key default gen_random_uuid()`;
    - `email text not null unique`, com check `email = lower(btrim(email))` e `char_length(email) <= 254`;
    - `created_at timestamptz not null default now()`.
    - RLS ligado, sem policy, `revoke all` de `public`, `anon`, `authenticated` e `service_role`, igual à `beta_allowlist`.
  - Função `public.join_waitlist(p_email text) returns void`:
    - `security definer`, `set search_path = ''`, `volatile`;
    - normaliza com `lower(btrim(p_email))`. Formato inválido (nulo, vazio, mais de 254 caracteres, sem exatamente um `@`, espaço ou caractere de controle) levanta `invalid_email` com SQLSTATE `22023`;
    - **tetos globais silenciosos:** se já entraram 300 linhas na última hora, ou a tabela tem 10.000 linhas, retorna sem inserir e sem erro;
    - `insert ... on conflict (email) do nothing`;
    - `revoke execute` de `public`; `grant execute` a `anon` e `authenticated`.
  - **Risco aceito:** com o `grant` a `anon`, a função também pode ser chamada direto pelo REST (`/rest/v1/rpc/join_waitlist`) com a chave pública, sem passar pelo limite da web. O estrago fica limitado pelos tetos do banco: só entra ruído, e nada é revelado, porque a função não devolve nada. O pior caso é alguém encher o teto da hora e atrasar pedidos legítimos por uma hora, o que é baixo no beta fechado. A alternativa, usar a chave secreta na web, está **recusada**: a service role não entra no app web (no-secrets.test).
- **Server action** `joinWaitlist(prev, formData)` em `apps/web/src/lib/waitlist/actions.ts`:
  - Usa uma action, não uma rota `/api`, para seguir o padrão das telas de auth (`FormState`, funciona sem JavaScript). Assim não entra rota nova em `docs/api.md`.
  - Validação com zod usando a mesma regra de email do `signUp` (trim, minúsculas, `max(254)`).
  - Campo isca `website`: se vier preenchido, devolve o mesmo sucesso sem gravar nada.
  - **Rate limit**, reusando `createRateLimiter`:
    - por IP: 5 pedidos a cada 10 min;
    - global: 60 por minuto, porque o IP pode ser forjado.
    - O IP vem de um helper novo, `clientIp(headers)`, que lê **só** o cabeçalho que a plataforma de deploy garante. O nome vem da env `DINO_TRUSTED_IP_HEADER`. Sem env (local), todos caem numa chave única `"local"`. Nunca usar o primeiro valor de `x-forwarded-for`, porque o cliente controla esse valor.
    - Mesma limitação da 7.8-1: memória de um processo só, item do checklist de deploy.
  - Chama `supabase.rpc("join_waitlist", { p_email })` com o cliente de servidor (chave pública).
  - **Respostas:**
    - sucesso, sempre o mesmo texto: `{ status: "success", message: WAITLIST_DONE }`;
    - email inválido: erro no campo;
    - rate limit: `RATE_LIMIT_ERROR`;
    - erro inesperado: mensagem genérica, com log sem o email.
    - O `22023` do banco vira o mesmo erro de campo.
    - Nunca repassar texto do Supabase.
- **Signup:** a action passa a devolver um marcador estável na recusa do gancho, para a tela mostrar o link:
  - adicionar `code?: "beta_closed"` ao `FormState`;
  - remover `BETA_CONTACT_EMAIL`; `BETA_CLOSED_ERROR` passa a ser o texto da Marina, sem email;
  - continua mapeando por `status === 403` (medido na 7.12).
- **Como o dono aprova (beta, manual):** arquivo `supabase/snippets/waitlist.sql`, comentado, para colar no editor SQL do painel do Supabase:
  1. **Pendentes:** emails da `waitlist` que não estão na `beta_allowlist` e não têm conta, do mais antigo para o mais novo.
  2. **Aprovar:** `insert into public.beta_allowlist (email, note) values ('<email>', 'waitlist') on conflict do nothing;`.
  3. **Avisar a pessoa:** obrigatório. O dono decidiu (15/12) manter a promessa "We'll email you when there's a spot" na tela. Ele manda o email à mão, para o mesmo endereço aprovado, usando o modelo `docs/design/textos/email-aprovacao-beta.md` (Marina). Um email automático fica para depois, porque exige o SMTP do checklist da 7.12.
  4. **Apagar:** `delete from public.waitlist where email = '<email>';`. Use isto a pedido da pessoa ou quando o beta acabar.
  O README do `supabase/` aponta para o arquivo.
- **Testes:**
  - pgTAP `b1_6_waitlist`:
    - `anon`, `authenticated` e `service_role` não leem nem escrevem a tabela;
    - a função normaliza maiúsculas e espaços;
    - email repetido não dá erro e não duplica;
    - os dois tetos retornam sem erro e sem inserir;
    - formato inválido levanta `22023`;
    - a função é `security definer` com `search_path` vazio e não é executável por `public`.
  - Testes da action:
    - a mesma resposta para email novo, repetido e com o teto atingido;
    - a isca não grava;
    - o rate limit funciona;
    - a falha do banco não vaza texto;
    - o log não contém o email.
- Branch `feat/back-waitlist`; regra 7.5 (sem `db:reset`; eu aplico com `migration up`). `db:types` precisa vir com a função nova.

**P-waitlist (Pedro), como fazer (depois da B1.6 na main, ou empilhado nela):**
- Componente `WaitlistForm`: um campo de email, a isca `website` escondida (fora da tela, `tabIndex={-1}`, `autoComplete="off"`, `aria-hidden`) e o botão. O sucesso troca o formulário pela mensagem fixa, com `role="status"`.
- Página pública `/waitlist` em `(marketing)`. Não entra em `PROTECTED_PREFIXES` nem em `GUEST_ONLY_PATHS`.
- **Landing:** sim, o formulário também fica na landing. Enquanto o beta for fechado, o `HeroUrlForm` (hero e CTA final) dá lugar ao `WaitlistForm`. Hoje ele leva a um `/signup` que recusa quem não tem convite, um funil que não fecha. "Log in" e "Sign up" ficam no topo para quem já foi convidado. A troca de volta acontece quando o beta abrir; não precisa de flag agora.
- **Recusa no signup:** quando `state.code === "beta_closed"`, o alerta neutro mostra o link "Join the waitlist" para `/waitlist`. **Não passar o email na URL** (vazaria em histórico e logs); a pessoa digita de novo.
- Os textos vêm de `docs/design/textos/cadastro-beta-fechado.md` (a Marina está ajustando).

**QA (Beatriz), depois das duas partes:**
- Roteiro ao vivo:
  - a resposta é idêntica nos cinco casos da regra 1;
  - a tabela não é lida por `anon`, `authenticated` nem `service_role` via REST;
  - a chamada direta ao RPC respeita os tetos;
  - a isca funciona;
  - o rate limit funciona.
- Atualizar o RLS-217 (o texto da recusa muda).
- **Nota para quem testa telas:** o navegador compartilhado em `localhost` carrega cookie de sessão de outros testes. Para testar cadastro, login ou lista de espera pela tela, use `127.0.0.1` ou um perfil limpo.

**Privacidade:** a lista guarda só email e data. Ela é apagada ao fim do beta ou a pedido. A política de privacidade, quando existir, cita a lista.

**Resultado da QA (15/12):** 79/79 verificações ao vivo (`apps/web/tests/e2e/waitlist-b1-6.e2e.mjs`, matriz §4.15, RLS-218 a 230). A landing ainda é o placeholder, sem o formulário: a landing com o `WaitlistForm` virou item obrigatório do checklist (§8).

## 7.14 Review da W3 (browser em container) e decisão sobre o seccomp (15/12)

**W3 aprovada** e na main. Conferido ao vivo no laboratório: o Chromium roda como `pwuser`, com todas as capabilities zeradas, `no-new-privileges`, filtro seccomp, rootfs só leitura, sem portas e sem volumes. Nenhum processo usa `--no-sandbox`. Os zygotes ficam num user namespace próprio, que é o sandbox do Chromium funcionando.

**Decisão sobre o seccomp: aceito o perfil upstream do Playwright v1.66.0 mais uma regra que libera a syscall `chroot`. Não usar `cap_add SYS_CHROOT`.**
- Liberar a syscall no seccomp não dá privilégio. O kernel continua exigindo `CAP_SYS_CHROOT` no namespace de quem chama. No namespace do container essa capability é 0, então o `chroot` falha. Só o zygote, dentro do namespace filho dele, consegue fazer o `chroot`, e é isso que o sandbox precisa.
- `cap_add SYS_CHROOT` daria uma capability real no namespace do container. Isso é pior.
- O arquivo upstream confere byte a byte com o oficial do Playwright v1.66.0 (SHA-256 no `seccomp.test.ts`). O derivado difere só nessa regra, e o teste garante isso.

**Riscos registrados (§8):** só foi testado no Docker Desktop do Mac (linuxkit). Também ficam como risco os user namespaces sem privilégio e a imagem base fixada por tag.

## 7.15 Review dos follow-ups da W2 (15/12)

**Aprovados** (merge 2ab8bc2): cabeçalhos citados em `Connection` saem na ida e na volta (até 64 tokens); o 504 diz "Gateway Timeout"; `denials.jsonl` tem teto de 5 MiB com rotação para `.1`; testTimeout de 15 s.

**Contrato D-5 com rotação (vale para a W4, orchestrator):**
1. Ler `denials.jsonl` **e** `denials.jsonl.1` e filtrar por `ts` dentro da janela do scan (início e fim da execução).
2. Se a linha mais antiga disponível (no `.1` ou, sem ele, no atual) for **mais nova** que o início do scan, houve rotação suficiente para perder registros. Nesse caso, a falta de uma negação não prova nada: o resultado de rede fica `inconclusive`. Nunca `blocked_by_policy` sem a linha, nunca "passou".
3. Isso é falha segura: o proxy nega do mesmo jeito; só o rótulo do relatório fica mais fraco. Com cerca de 100 bytes por linha, perder registro exige mais de ~50 mil negações num scan. Um alvo hostil pode tentar isso de propósito; o limite de pedidos por execução da W4 reduz esse risco.
4. Teste da W4: forçar duas rotações durante um scan (teto pequeno, 4096) e conferir `inconclusive`.

**Teste instável (causa encontrada, 15/12):** "DNS que não responde vira 504" falhou 3 vezes em 10 rodadas completas e 1 vez em 22 rodadas isoladas, com a máquina sem carga. O proxy respondeu certo. A causa está no `raw()` do `proxy.test.ts`: ele espera uma janela **fixa** de 600 ms. Quando o processo de teste fica parado por alguns segundos (medido: 6 s), o temporizador que fecha o socket dispara antes de a resposta ser lida, e o teste recebe uma string vazia. Correção (Caio): o `raw()` termina quando a resposta chega ou o servidor fecha, com a janela só como teto (5 s); nas requisições em forma absoluta, mandar `Connection: close`. Não afrouxar nenhuma asserção.

**Resolvido (15/12, merge b481b2a):** `raw()` sem janela fixa (teto de 5 s, `Connection: close` em forma absoluta, CONNECT sem payload termina 250 ms depois do 200). Nenhuma asserção mudou. Em 14 rodadas, 12 verdes; as 2 falhas foram timeouts de 15 s em testes diferentes, durante congelamentos de ~25 s do host medidos por um monitor de event loop (logs do Caio). Nas 11 rodadas sem congelamento, 11 verdes. Aceito: nenhum teste sobrevive a um host parado 25 s, e o sintoma antigo (string vazia) não voltou. Ressalva menor: no teste do túnel inundado, uma parada do processo pode fazer o `raw()` ler só o 200 e passar sem medir o limite; a regressão continua pega nas rodadas normais.

## 7.16 Review da W4 (orchestrator e `initial_load`) (15/12)

**Aprovada** (merge 9965075). Conferido no código: só o orchestrator recebe `SUPABASE_SECRET_KEY` (teste no lab inspeciona o env do browser e do proxy); L2 refaz URL e DNS antes de abrir o browser; `error_message` e `observed` saem só de mapas fixos (`codes.ts`); logs só com host, ids e `describeError` (nome e código, nunca mensagem); evidência redigida e validada por zod (`@dino/shared/evidence`), com os ids de artefato fora da redação; contexto novo por scan, fechado no `finally`; screenshot mascarado; update sempre filtrado por `locked_by`. O cabeçalho `X-Dino-Egress-*` vindo do alvo é removido pelo proxy, então um app não forja a negação.

**Contrato D-5 (7.15) implementado:** lê `denials.jsonl` e `.1`; com rotação (ou leitura só do fim), a linha mais antiga precisa ser anterior ao início do scan, senão `inconclusive/denial_log_incomplete`. Ressalva menor: uma rotação entre a leitura do `.1` e a do atual pode esconder linhas; o resultado errado possível é só um rótulo mais fraco, nunca "passou".

**Verificação da Helena:** `pnpm check` verde (shared 511, worker 170, web 146, egress-proxy 165), format ok, build ok, 0 segredos no bundle. Lab: proxy 32 + 1 skip. Orchestrator: 2 rodadas, 40/42 e 23/24; cada um dos 24 testes passou em pelo menos uma. As 3 falhas são de tempo (timeout de 90 s, cancelamento em 28 s contra 25 s) e coincidem com o Mac dormindo na bateria: `pmset` registra 927 s de sono numa rodada, e o monitor de event loop mediu 788 s na outra, igual à duração do teste que falhou. Não é do código.

**Decisões:**
- (a) **Aceito:** orchestrator do lab atrás de perfis do compose, fora do `lab:up`, com a trava de "scan pendente de outra pessoa". A trava tem janela de corrida (alguém enfileira durante o teste); aceitável no lab.
- (b) **Aceito por ora:** a heurística de 502/503/504 do proxy só erra para `inconclusive`, nunca para "o app falhou". **Aprovado para a W2 (Caio, semana 2):** o proxy marca as próprias respostas de erro com `X-Dino-Egress-Error: <motivo>` (o proxy já remove `x-dino-egress-*` vindo do alvo, então não dá para forjar). Com ele, o orchestrator troca a heurística pelo cabeçalho.
- (c) **Unificar `worker_lost` e os demais textos de erro de scan:** um mapa único em `@dino/shared` (código → texto); worker e web importam dele, e a web mostra o texto pelo `error_code`, não por `error_message`. O texto do `sweep_stale_scans` passa a ser igual ao do mapa (migration nova, Júlia). **Feito (merge b07c50f, migration 20261215001100):** o teste de laboratório da W4 compara o texto gravado pelo sweep com `SCAN_ERROR_MESSAGES.worker_lost`, o que amarra o SQL ao TS. **Web e worker (merge 668b73b, Pedro):** o mapa único está em `packages/shared/src/scan-errors.ts`; a web mostra o texto pelo `error_code` (código desconhecido vira `internal_error`) e lê `evidence`/`summary` pelos schemas de `@dino/shared/evidence` (fora do contrato: evidência vazia, a UI mostra "—"). Pendência de texto (Marina): "worker" em `worker_lost` é jargão; e a tela de falha (`scan-failed.tsx`) diz sempre "This is on our side, not a bug in your app.", o que não combina com `target_blocked`/`invalid_target` (o endereço digitado é o problema). Se mudar, mudar no mapa **e** numa migration nova do `sweep_stale_scans`. Web: Pedro, junto com a troca dos parsers de `evidence.ts`. Antes do primeiro usuário externo.
- (d) `feat/worker-browser` apagada (o conteúdo é idêntico ao merge 700da05).

## 7.17 Site em três idiomas (15/12)

Pedido do dono via Fernando: o site detecta o país e se traduz em inglês, espanhol e português. O plano completo está em [i18n.md](i18n.md), executado pelo Pedro, com uma migration pequena da Júlia e validação da Beatriz. Pontos que afetam o restante deste plano:

- A web traduz tudo por código e nunca mostra texto do banco gerado pelo sistema (`error_message`, `observed`, `expected`). O worker continua gravando inglês para suporte.
- Achados da semana 2: os achados por regra guardam código e parâmetros; o texto do Claude é gerado no idioma de `scans.locale`.
- O checklist de deploy (§8) ganha `DINO_TRUSTED_COUNTRY_HEADER` e confere o `Cache-Control` `private, no-store` nas páginas de auth.

## 8. Riscos e limitações conhecidas da semana 1

- **Limite por conta, não por pessoa** (observação da Beatriz, 14/12): uma conta nova começa com o limite zerado. Isso é por design; a defesa está na 7.12: lista de emails permitidos no beta fechado, e CAPTCHA antes do beta aberto. Checklist de deploy (nuvem):
  - confirmação de email ligada;
  - SMTP próprio e `email_sent` baixo;
  - `sign_in_sign_ups` no máximo 30 a cada 5 min;
  - gancho `before_user_created` ligado;
  - `beta_allowlist` sem linha de domínio;
  - lista de espera da 7.13 (B1.6 + telas) na main e no ar, e `BETA_CONTACT_EMAIL` removido do código (substitui o item antigo do email de contato);
  - landing real (02) na main com o `WaitlistForm` no hero e no CTA final, no lugar do placeholder (decisão do Fernando, 15/12: obrigatória antes do primeiro externo). **Feito em 15/12 (merge 8dda72a)**;
  - as promessas da landing precisam ser verdade antes que um externo rode scan. Hoje elas descrevem o produto planejado: mascaramento de senha, email e cartão no screenshot (W4, 5.4 item 7) e apagamento dos screenshots em 30 dias (D8, semana 4);
  - ~~antes de ligar o `HeroUrlForm` (beta aberto): `normalizeAppUrl` recusa URL com usuário ou senha~~ **feito em 15/12 (merge d79318a), com teste**;
  - `NEXT_PUBLIC_SITE_URL` com a URL pública `https` em produção. Sem ela, o `getSiteUrl()` cai em silêncio em `http://localhost:3000`, e o og:image, o twitter:image e os redirects de auth apontam para lá. Conferir as meta tags na URL pública depois do deploy;
  - `DINO_TRUSTED_IP_HEADER` configurado com o cabeçalho que a plataforma garante (sem ele, o rate limit da lista de espera vira uma chave única);
  - o dono sabe rodar `supabase/snippets/waitlist.sql` (pendentes, aprovar, apagar);
  Se o app ganhar "excluir projeto", repetir o RLS-205 por esse caminho.

- **Checklist de deploy (nuvem), achado C da validação da B2:** no Supabase local, a resposta do storage para a URL assinada vem sem `X-Content-Type-Options: nosniff` e sem `Cache-Control`. No projeto da nuvem, conferir esses cabeçalhos. Se faltarem: servir os artefatos só como `image/png`/`image/jpeg`/`application/json`, sempre em `<img>` ou baixados, nunca abertos como página, ou fazer um proxy pela nossa rota com `nosniff` e `private, no-store`. Os outros itens obrigatórios do checklist estão na 7.8-1 (rate limit no banco) e na 7.10 (B1.4, já feita).
- **Checklist de deploy (nuvem), i18n (7.17):** `DINO_TRUSTED_COUNTRY_HEADER` com o cabeçalho de país da plataforma; `private, no-store` nas páginas de auth; e o teste de rewrite do proxy. Com a configuração real de deploy (`HOSTNAME`/bind e porta), rodar `curl -sL --max-redirs 5 -o /dev/null -w "%{http_code} %{num_redirects}"` em `/login`, `/signup` e `/dashboard` (com sessão de teste) e exigir `200` com 0 redirects (`/pt/login`: 1). Motivo: com `next start -H 127.0.0.1` o rewrite vira externo e entra em loop de 308 (detalhe em [i18n.md](i18n.md) §8).
- **Checklist de deploy (nuvem), `NEXT_PUBLIC_SITE_URL` obrigatória (QA do i18n, 15/12):** sem ela, `getSiteUrl()` cai em `http://localhost:3000`. Isso quebra a og:image, o canonical e o hreflang (via `metadataBase`) e os links de confirmação de e-mail e de reset de senha. No deploy, a env tem de ser a URL `https://` pública, sem barra final. Conferir com `curl` em `/en` que `og:image` e `canonical` apontam para o domínio real. No código, o build de produção falha sem a env (tarefa do Pedro).
- **Para rever no lançamento público, não bloqueia o beta: `/en`, `/es`, `/pt` e `/{seg}/waitlist` saem `private, no-cache, no-store`.** Hoje o proxy roda nessas páginas (sessão do Supabase), igual à landing na `main`. Para o beta foi aceito (decisão da Helena, ponto 5 do review da `feat/i18n`). O plano do i18n (§2) queria essas páginas estáticas e cacheáveis em CDN. Antes do lançamento público: tirar as páginas com prefixo do caminho da sessão no proxy e servir com cache público, uma URL por idioma, sem `Vary: Cookie`. Depois medir o tempo de resposta e conferir que nenhum `Set-Cookie` sai nelas.

- **Screenshot não é redigido por OCR.** Só os campos sensíveis são mascarados. Dados pessoais visíveis na página do alvo podem aparecer na imagem. Mitigação: storage privado, URL assinada de 5 min e retenção (D8).
- **Vazamento de DNS:** o browser não resolve nomes (quem resolve é o proxy), mas o DNS embutido do Docker existe na rede interna. Isso permite consultas DNS, não conexões. Não é SSRF. Fica registrado.
- **Service role no orchestrator:** ele ignora RLS. Mitigação: só nesse container, filtro por `locked_by`, sem acesso do browser. Evolução: role Postgres dedicada com grants mínimos (semana 4).
- **Limites por execução no proxy são globais** (concorrência 1). O mesmo vale para o registro de negações (7.16): ele não diz de qual scan é a negação, então só é confiável com um scan por vez num proxy. Com concorrência maior, o proxy precisa identificar a execução (por exemplo, credencial de proxy por contexto). Fica para a semana 4.
- **Sem exclusão de dados na UI** até a semana 3 (a política de storage já permite).
- **Browser em container testado só no Docker Desktop do Mac (linuxkit)** (7.14). Num host Linux nativo e no CI (semana 3), conferir:
  - `kernel.unprivileged_userns_clone`;
  - no Ubuntu, `kernel.apparmor_restrict_unprivileged_userns` (ou um perfil AppArmor para o Chromium).
  Se o sandbox não subir, o browser **falha fechado**. Nunca usar `--no-sandbox` como saída. Risco residual aceito: user namespaces sem privilégio são superfície de ataque do kernel. É o preço do sandbox do Chromium, e sem sandbox é pior.
- **Testes de tempo instáveis com a máquina carregada** (15/12): timeouts de 5 s intermitentes no `infra/egress-proxy` ("CIDR de laboratório", "fecha o túnel parado"; com o Caio) e no `apps/web` `lib/waitlist/client-ip.test.ts` (IPv6). **Web resolvida em 15/12 (merge 351ec97):** o teste não tem relógio; a causa era a disputa de CPU entre suítes paralelas. Correção na config do vitest (`maxWorkers: 4`, timeouts de 20 s e 30 s), sem mexer em asserção. O código não tem falha conhecida. Corrigir com relógio falso ou timeout maior, nunca afrouxando a asserção. No proxy, a causa era a janela fixa do `raw()` (7.15), **resolvida em b481b2a**; o que sobra são congelamentos do host (~25 s, DarkWake), não do código.
- **Orchestrator em produção sai pela rede `egress` sem filtro** (precisa do Supabase). No deploy (semana 3), limitar a saída dele ao host do Supabase no firewall.
- **Testes de laboratório num Mac na bateria:** o Mac dorme no meio da rodada (7.16). Rodar o `lab:smoke` na tomada; no CI (semana 3) isso some.
- **Imagem base do browser fixada por tag** (`playwright:v1.66.0-noble`), não por digest. Fixar por digest na semana 3 (cadeia de suprimentos).
