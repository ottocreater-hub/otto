-- B1.5 (plano 7.12): beta fechado. Só se cadastra quem está em `beta_allowlist` (e-mail exato ou domínio).
--
-- A recusa acontece no gancho `before_user_created` do Supabase Auth (GoTrue), configurado em
-- supabase/config.jsonc. O gancho chama `public.before_user_created_hook` com o usuário que vai ser criado.
-- Em SQL puro (insert direto em auth.users, como fazem os testes pgTAP) o gancho não roda: ele é do GoTrue.
create table public.beta_allowlist (
  id         uuid primary key default gen_random_uuid(),
  email      text unique,   -- e-mail exato, sempre minúsculo e sem espaços nas pontas
  domain     text unique,   -- domínio exato (sem subdomínios), minúsculo e sem "@"
  note       text,
  created_at timestamptz not null default now(),
  constraint beta_allowlist_email_normalized check (email is null or email = lower(btrim(email))),
  constraint beta_allowlist_email_not_empty  check (email is null or email <> ''),
  constraint beta_allowlist_domain_normalized check (
    domain is null or (domain = lower(btrim(domain)) and domain <> '' and position('@' in domain) = 0)
  ),
  -- exatamente um dos dois preenchido
  constraint beta_allowlist_one_of check ((email is null) <> (domain is null))
);

-- RLS ligado, sem policy e sem grant: nem anon, nem authenticated, nem service_role leem ou escrevem.
-- As linhas entram por SQL (editor do Supabase) pelo dono ou pelo Fernando. Só a função abaixo lê.
alter table public.beta_allowlist enable row level security;
revoke all on public.beta_allowlist from public, anon, authenticated, service_role;

-- Gancho: devolve '{}' para permitir ou o erro 403 `signup_not_allowed` para recusar.
-- Falha fechada: e-mail nulo, vazio ou malformado é recusado.
create function public.before_user_created_hook(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_email  text := lower(btrim(event -> 'user' ->> 'email'));
  v_domain text;
begin
  if v_email is not null and v_email ~ '^[^@[:space:]]+@[^@[:space:]]+$' then
    v_domain := substring(v_email from '@([^@]*)$');
    if exists (
      select 1 from public.beta_allowlist a
      where a.email = v_email or a.domain = v_domain
    ) then
      return '{}'::jsonb;
    end if;
  end if;

  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'signup_not_allowed'));
end;
$$;

-- Só o GoTrue (supabase_auth_admin) executa. Ele precisa de USAGE no schema para achar a função.
revoke all on function public.before_user_created_hook(jsonb) from public, anon, authenticated, service_role;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.before_user_created_hook(jsonb) to supabase_auth_admin;
