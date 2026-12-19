-- Dino: bucket privado e políticas de storage (plano semana 1, seções 3.2 e 4)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('scan-artifacts', 'scan-artifacts', false, 10485760,
        array['image/png','image/jpeg','application/json'])
on conflict (id) do nothing;

create policy artifacts_select_own on storage.objects
  for select to authenticated
  using (bucket_id = 'scan-artifacts'
         and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy artifacts_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'scan-artifacts'
         and (storage.foldername(name))[1] = (select auth.uid())::text);
-- Sem insert/update para authenticated: só o worker (service role) grava artefatos.
