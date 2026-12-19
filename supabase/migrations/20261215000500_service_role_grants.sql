-- Dino B1.1: grants explícitos do service_role (plano semana 1, seção 7.3).
-- Com api.auto_expose_new_tables = false nada é concedido por padrão. O service_role
-- (worker/orchestrator) recebe só o necessário: sem TRUNCATE, TRIGGER nem REFERENCES.

revoke all on public.profiles, public.projects, public.scans,
              public.test_cases, public.findings, public.scan_artifacts
  from service_role;

grant select, insert, update, delete
  on public.profiles, public.projects, public.scans,
     public.test_cases, public.findings, public.scan_artifacts
  to service_role;

-- Mesmo com api.auto_expose_new_tables = false, a imagem do Supabase ainda concede TRUNCATE,
-- REFERENCES e TRIGGER a anon/authenticated/service_role em tabelas novas criadas pelo postgres.
-- Remove isso do default: toda tabela futura nasce sem nenhum privilégio para esses roles.
alter default privileges in schema public
  revoke all on tables from anon, authenticated, service_role;
