-- B1.6 (plano 7.13): lista de espera do beta fechado.
--
-- Guarda SÓ e-mail e data (nada de IP, user agent ou nome). Ninguém lê nem escreve a tabela pela API:
-- a escrita passa por `join_waitlist`, que não devolve nada, e a leitura é do dono pelo editor SQL
-- do painel (supabase/snippets/waitlist.sql).
create table public.waitlist (
  id         uuid primary key default gen_random_uuid(),
  email      text not null unique,
  created_at timestamptz not null default now(),
  constraint waitlist_email_normalized check (email = lower(btrim(email))),
  constraint waitlist_email_length     check (char_length(email) <= 254)
);
create index waitlist_created_at_idx on public.waitlist (created_at);

-- RLS ligado, sem policy e sem grant: nem anon, nem authenticated, nem service_role.
alter table public.waitlist enable row level security;
revoke all on public.waitlist from public, anon, authenticated, service_role;

-- Entrada na lista. Resposta SEMPRE igual para o chamador: não devolve nada e não erra para e-mail repetido,
-- nem quando um teto global foi atingido (o pedido é descartado em silêncio). Só erra para formato inválido
-- (`invalid_email`, 22023), que o chamador mostra como erro de campo.
--
-- Tetos globais silenciosos: 300 por hora e 10 mil no total. Existem porque `anon` pode chamar a função direto
-- pelo REST com a chave pública, sem passar pelo limite da web. O pior caso é alguém encher o teto da hora e
-- atrasar pedidos legítimos por até uma hora; nada é revelado (a função não devolve nada).
create function public.join_waitlist(p_email text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(p_email));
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

  insert into public.waitlist (email) values (v_email) on conflict (email) do nothing;
end;
$$;

revoke all on function public.join_waitlist(text) from public, anon, authenticated, service_role;
grant execute on function public.join_waitlist(text) to anon, authenticated;
