-- CROF : permettre à tous les membres connectés de voir et publier les blogs partagés.
-- À exécuter dans Supabase > SQL Editor.
-- La suppression reste réservée à la règle administrateur déjà installée.

alter table public.posts enable row level security;

drop policy if exists "Membres connectes voient tous les blogs" on public.posts;
create policy "Membres connectes voient tous les blogs"
  on public.posts for select
  to authenticated
  using (true);

drop policy if exists "Membres connectes publient des blogs" on public.posts;
create policy "Membres connectes publient des blogs"
  on public.posts for insert
  to authenticated
  with check (true);

drop policy if exists "Membres connectes modifient les blogs" on public.posts;
create policy "Membres connectes modifient les blogs"
  on public.posts for update
  to authenticated
  using (true)
  with check (true);

grant usage on schema public to authenticated;
grant select, insert, update on table public.posts to authenticated;

do $
begin
  alter publication supabase_realtime add table public.posts;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;
