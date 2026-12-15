-- ════════════════════════════════════════════════════════════════════════════
-- CRONOVA · 04_cronova_borrar.sql
-- Borrado real: cuando eliminas una cita en CRONOVA, se borra por completo de la
-- nube (y también sus versiones anteriores del historial). No queda nada.
-- Además limpia lo que se había eliminado antes y quedaba guardado oculto.
-- Se puede ejecutar más de una vez.
-- ════════════════════════════════════════════════════════════════════════════

begin;

-- Permiso para borrar solo tus propias filas
grant delete on table public.orb_items to authenticated;
drop policy if exists "orb borrar mios" on public.orb_items;
create policy "orb borrar mios" on public.orb_items
  for delete to authenticated using (user_id = (select auth.uid()));

-- Al borrar una cita, se borra también su historial
create or replace function public.orb_items_despues_delete()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.orb_historial where user_id = old.user_id and coleccion = old.coleccion and id = old.id;
  return old;
end $$;
drop trigger if exists orb_items_despues_delete on public.orb_items;
create trigger orb_items_despues_delete after delete on public.orb_items
  for each row execute function public.orb_items_despues_delete();

-- Limpieza: lo que se había eliminado antes queda borrado de verdad
delete from public.orb_items where deleted_at is not null;
delete from public.orb_historial h
 where not exists (select 1 from public.orb_items i where i.user_id = h.user_id and i.coleccion = h.coleccion and i.id = h.id);

-- Para que el iPhone y el Mac se enteren al instante cuando borras algo
alter table public.orb_items replica identity full;

commit;

-- Comprobación: debe mostrar la regla "orb borrar mios"
select policyname, cmd from pg_policies where tablename = 'orb_items' order by policyname;
