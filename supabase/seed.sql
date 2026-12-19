-- Sem dados reais. Usuários de teste são criados pelos testes (pgTAP) ou pelo Studio local.
--
-- Beta fechado (B1.5): só o domínio reservado `example.test` (nunca recebe e-mail) entra na lista,
-- para os roteiros da QA continuarem criando usuários @example.test. Na nuvem a tabela começa vazia
-- e só leva e-mails, nunca domínio (checklist de deploy).
insert into public.beta_allowlist (domain, note)
values ('example.test', 'dev/QA local: domínio reservado, nunca recebe e-mail')
on conflict (domain) do nothing;
