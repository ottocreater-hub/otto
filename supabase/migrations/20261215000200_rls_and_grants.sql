-- Dino: RLS e grants explícitos (plano semana 1, seção 4)
-- As políticas de storage.objects ficam em 20261215000400_storage.sql, depois do bucket.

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
