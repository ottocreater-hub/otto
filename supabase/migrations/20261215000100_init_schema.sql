-- Dino: schema inicial (plano semana 1, seção 3.1)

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
