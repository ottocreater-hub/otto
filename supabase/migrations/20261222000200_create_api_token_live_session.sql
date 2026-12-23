-- Só uma sessão ainda viva cria token. Trocar a senha encerra as outras sessões no Auth, mas o JWT delas vale até
-- expirar (1 h): sem esta checagem, quem estava na conta criava um token novo, que sobreviveria à troca.
-- Os privilégios da função (só authenticated) são mantidos pelo `create or replace`.
create or replace function public.create_api_token(p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_name  text := btrim(p_name);
  v_token text;
  v_id    uuid;
  v_at    timestamptz;
  v_sid   text := auth.jwt() ->> 'session_id';
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_name is null or char_length(v_name) not between 1 and 60 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('api_tokens:' || v_uid::text, 0));
  -- Depois do lock: se a senha acabou de ser trocada em outra sessão, esta já não existe mais.
  if v_sid is not null and not exists (select 1 from auth.sessions s where s.id = v_sid::uuid and s.user_id = v_uid) then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if (select count(*) from public.api_tokens where user_id = v_uid and revoked_at is null) >= 10 then
    raise exception 'token_limit_reached' using errcode = 'P0001';
  end if;

  v_token := 'dino_' || encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.api_tokens (user_id, name, token_hash, prefix)
  values (v_uid, v_name, sha256(convert_to(v_token, 'UTF8')), left(v_token, 13))
  returning id, created_at into v_id, v_at;

  return jsonb_build_object('id', v_id, 'name', v_name, 'prefix', left(v_token, 13),
                            'created_at', v_at, 'token', v_token);
end;
$$;
