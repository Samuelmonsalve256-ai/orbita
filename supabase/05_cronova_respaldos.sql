-- ════════════════════════════════════════════════════════════════════════════
-- CRONOVA · 05_cronova_respaldos.sql
-- Carpeta privada de respaldos: "cronova-respaldos".
-- Cada domingo a las 11:00 p. m. la función cronova-avisos guarda ahí una copia
-- de todas tus citas y ajustes (se conservan los últimos 12). También puedes
-- hacer un respaldo cuando quieras desde CRONOVA → Ajustes → Respaldos.
-- Solo tu cuenta puede ver, crear o borrar tus respaldos.
-- Se puede ejecutar más de una vez.
-- ════════════════════════════════════════════════════════════════════════════

insert into storage.buckets (id, name, public)
values ('cronova-respaldos', 'cronova-respaldos', false)
on conflict (id) do update set public = false;

drop policy if exists "cronova respaldos: ver los mios"    on storage.objects;
drop policy if exists "cronova respaldos: crear los mios"  on storage.objects;
drop policy if exists "cronova respaldos: borrar los mios" on storage.objects;
drop policy if exists "cronova respaldos: cambiar los mios" on storage.objects;

create policy "cronova respaldos: ver los mios" on storage.objects for select to authenticated
  using (bucket_id = 'cronova-respaldos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "cronova respaldos: crear los mios" on storage.objects for insert to authenticated
  with check (bucket_id = 'cronova-respaldos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "cronova respaldos: cambiar los mios" on storage.objects for update to authenticated
  using (bucket_id = 'cronova-respaldos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "cronova respaldos: borrar los mios" on storage.objects for delete to authenticated
  using (bucket_id = 'cronova-respaldos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Comprobación: debe mostrar la carpeta cronova-respaldos (privada)
select id, public from storage.buckets where id = 'cronova-respaldos';
