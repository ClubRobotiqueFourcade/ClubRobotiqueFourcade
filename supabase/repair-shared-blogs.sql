-- CROF : configuration des blogs partages.
-- A executer dans Supabase > SQL Editor apres profiles.sql.

create table if not exists public.posts (
  id text primary key,
  data jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.posts enable row level security;

drop policy if exists "Membres connectes voient tous les blogs" on public.posts;
create policy "Membres connectes voient tous les blogs"
  on public.posts for select to authenticated using (true);

drop policy if exists "Membres connectes publient des blogs" on public.posts;
create policy "Membres connectes publient des blogs"
  on public.posts for insert to authenticated with check (true);

drop policy if exists "Membres connectes modifient les blogs" on public.posts;
create policy "Membres connectes modifient les blogs"
  on public.posts for update to authenticated using (true) with check (true);

-- Supprime les anciennes regles DELETE pour ne conserver que celle de Tony.
do $$
declare policy_row record;
begin
  for policy_row in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'posts'
      and cmd = 'DELETE'
  loop
    execute format('drop policy if exists %I on public.posts', policy_row.policyname);
  end loop;
end;
$$;

create policy "Seul Tony peut supprimer les annonces"
  on public.posts for delete to authenticated
  using (
    exists (
      select 1
      from public.profiles
      where public.profiles.id = (select auth.uid())
        and lower(public.profiles.username) = 'tony'
    )
  );

grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.posts to authenticated;
grant select, update on table public.profiles to authenticated;

do $$
begin
  alter publication supabase_realtime add table public.posts;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;
