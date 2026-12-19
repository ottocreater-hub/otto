-- i18n (docs/planos/i18n.md §4.2): o Dino passa a falar en, es e pt-BR. O banco guarda só o código do idioma;
-- a web nunca mostra texto gerado pelo sistema que veio daqui (ela traduz pelo código).
--
-- Lista de idiomas: 'en', 'es', 'pt-BR' (a mesma de @dino/shared, `LOCALES`). Um idioma novo exige uma migration
-- que troque os checks abaixo. Os checks usam `in (...)`, sem função, para o Postgres validar sem custo extra.
--
-- 1) scans.locale: idioma em que o scan foi pedido (a IA gera título/descrição/prompt de correção nele, semana 2).
--    Ninguém escreve a coluna direto: `authenticated` não tem INSERT em scans; o valor entra por `request_scan`.
-- 2) projects.authorization_locale: em que idioma o usuário VIU o texto de autorização v1 (evidência para o advogado).
--    Entra no INSERT do projeto e não muda mais (o UPDATE do usuário continua só em `name`).
-- 3) waitlist.locale: idioma da pessoa na lista (opcional), para responder no idioma certo na aprovação.
--    Valor fora da lista vira NULL em `join_waitlist`: nunca barra o pedido nem revela nada.
--
-- Linhas que já existem ficam com 'en' (a UI sempre foi em inglês); waitlist.locale fica NULL.

-- ===== colunas =====
alter table public.scans
  add column locale text not null default 'en' check (locale in ('en','es','pt-BR'));

alter table public.projects
  add column authorization_locale text not null default 'en' check (authorization_locale in ('en','es','pt-BR'));

alter table public.waitlist
  add column locale text check (locale is null or locale in ('en','es','pt-BR'));

-- authenticated insere o idioma do texto de autorização junto com o projeto (os outros grants não mudam).
grant insert (authorization_locale) on public.projects to authenticated;

-- ===== request_scan(uuid) -> request_scan(uuid, text default 'en') =====
-- Troca de assinatura: manter as duas deixaria a chamada `request_scan(uuid)` ambígua (SQL e PostgREST).
-- Chamadas só com `p_project_id` continuam valendo (o 2º parâmetro tem default). O corpo é o da migration 0800
-- (security definer, search_path vazio, daily_scan_limit antes de scan_already_active) mais o idioma:
-- NULL vira 'en'; valor fora da lista dá invalid_locale (22023) antes de qualquer leitura ou escrita.
drop function public.request_scan(uuid);

create function public.request_scan(p_project_id uuid, p_locale text default 'en') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid     uuid := auth.uid();
  v_locale  text := coalesce(p_locale, 'en');
  v_url     text;
  v_id      uuid;
  v_counted integer;
  v_total   integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if v_locale not in ('en','es','pt-BR') then
    raise exception 'invalid_locale' using errcode = '22023';
  end if;

  select p.base_url into v_url
  from public.projects p
  where p.id = p_project_id and p.user_id = v_uid;
  if v_url is null then
    raise exception 'project_not_found' using errcode = 'P0002';
  end if;

  select count(*),
         count(*) filter (where not u.dino_fault)
    into v_total, v_counted
  from public.scan_usage u
  where u.user_id = v_uid and u.created_at > now() - interval '24 hours';

  if v_total >= 30 or v_counted >= 10 then
    raise exception 'daily_scan_limit' using errcode = 'P0001';
  end if;

  begin
    insert into public.scans (project_id, user_id, target_url, config, locale)
    values (p_project_id, v_uid, v_url,
            jsonb_build_object('profile','default','viewports', jsonb_build_array('desktop')), v_locale)
    returning id into v_id;  -- o trigger grava a linha em scan_usage na mesma transação
  exception when unique_violation then
    raise exception 'scan_already_active' using errcode = 'P0001';
  end;

  return v_id;
end;
$$;

revoke all on function public.request_scan(uuid, text) from public, anon;
grant execute on function public.request_scan(uuid, text) to authenticated;

-- ===== join_waitlist(text) -> join_waitlist(text, text default null) =====
-- Mesma troca de assinatura. Igual à da migration 1000, mais o idioma (guardado só se estiver na lista).
drop function public.join_waitlist(text);

create function public.join_waitlist(p_email text, p_locale text default null) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_email  text := lower(btrim(p_email));
  v_locale text := case when p_locale in ('en','es','pt-BR') then p_locale else null end;
begin
  if v_email is null
     or char_length(v_email) > 254
     or v_email !~ '^[^@[:space:][:cntrl:]]+@[^@[:space:][:cntrl:]]+$' then
    raise exception 'invalid_email' using errcode = '22023';
  end if;

  if (select count(*) from public.waitlist where created_at > now() - interval '1 hour') >= 300
     or (select count(*) from public.waitlist) >= 10000 then
    return;
  end if;

  insert into public.waitlist (email, locale) values (v_email, v_locale) on conflict (email) do nothing;
end;
$$;

revoke all on function public.join_waitlist(text, text) from public, anon, authenticated, service_role;
grant execute on function public.join_waitlist(text, text) to anon, authenticated;
