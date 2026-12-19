-- Lista de espera do beta fechado (B1.6, plano 7.13). Para o dono colar no editor SQL do painel do Supabase
-- (ele roda como postgres; a API pública NÃO lê estas tabelas). Rode cada bloco separado.
-- Privacidade: a lista guarda só e-mail e data. Não copie para planilhas nem chats.

-- 1) PENDENTES: na lista de espera, ainda sem convite e sem conta. Do mais antigo para o mais novo.
select w.email, w.created_at
from public.waitlist w
where not exists (
        select 1 from public.beta_allowlist a
        where a.email = w.email or a.domain = split_part(w.email, '@', 2)
      )
  and not exists (select 1 from auth.users u where lower(u.email) = w.email)
order by w.created_at asc;

-- 2) APROVAR: troque o e-mail e rode. Em minúsculas e sem espaços (a tabela recusa o contrário).
-- insert into public.beta_allowlist (email, note) values ('pessoa@exemplo.com', 'waitlist')
-- on conflict do nothing;

-- 3) AVISAR a pessoa: OBRIGATÓRIO, porque a tela da lista de espera promete "We'll email you when there's a spot"
--    (decisão do dono). Mande o e-mail à mão, para o mesmo endereço aprovado, usando o modelo pronto (assunto e texto):
--    docs/design/textos/email-aprovacao-beta.md
--    E-mail automático fica para depois: exige o SMTP próprio do checklist de deploy (plano 7.12).

-- 4) APAGAR da lista de espera (a pedido da pessoa ou quando o beta acabar). Troque o e-mail.
-- delete from public.waitlist where email = 'pessoa@exemplo.com';

-- 5) QUANTOS: total e na última hora (os tetos do banco são 10 mil no total e 300 por hora).
-- select count(*) as total,
--        count(*) filter (where created_at > now() - interval '1 hour') as ultima_hora
-- from public.waitlist;
