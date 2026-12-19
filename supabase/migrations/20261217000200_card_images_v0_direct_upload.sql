-- Imagens v0 (demo local): o navegador envia direto ao Storage com a sessão do usuário, sem RPC de reserva.
-- Troca só a política de INSERT do bucket `card-images`: em vez de exigir uma reserva `pending`, vale a regra
-- mínima, cada um grava só na própria pasta (<user_id>/...). Select e delete por pasta, o bucket privado
-- (10 MB, jpg/png/webp/gif) e a ausência de política de UPDATE (ninguém sobrescreve) ficam como na migração anterior.
-- A tabela card_images e as RPCs da v1 seguem no banco, sem uso na v0.
--
-- ATENÇÃO: a v1 (docs/planos/criadores-imagens.md) VOLTA a exigir a reserva `pending`, a miniatura e os tetos
-- no servidor antes de qualquer lançamento público. Para isso, recriar `card_images_obj_insert` com
-- `public.card_image_upload_allowed(name)` e remover `card_images_obj_insert_v0`.
drop policy card_images_obj_insert on storage.objects;
create policy card_images_obj_insert_v0 on storage.objects for insert to authenticated
  with check (bucket_id = 'card-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
