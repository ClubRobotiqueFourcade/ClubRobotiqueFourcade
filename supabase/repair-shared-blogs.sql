-- CROF : réparation complète des profils et des blogs partagés.
-- À exécuter UNE FOIS dans Supabase > SQL Editor, puis cliquer sur Run.
-- Les membres connectés peuvent lire, publier et modifier les blogs.
-- Seul le compte dont le pseudo public est "Tony" peut supprimer.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  created_at timestamptz not null default now(),
  constraint profiles_username_length check (char_length(username) between 3 and 24),
  constraint profiles_username_format check (username ~ '^[A-Za-z0-9._-]{3,24}$')
);
create unique index if not exists profiles_username_lower_unique
  on public.profiles (lower(username));
alter table public.profiles enable row level security;

drop policy if exists "Les profils sont visibles par tous" on public.profiles;
create policy "Les profils sont visibles par tous"
  on public.profiles for select to authenticated using (true);
drop policy if exists "Un membre modifie son propre profil" on public.profiles;
create policy "Un membre modifie son propre profil"
  on public.profiles for update to authenticated
  using (auth.uid() = id) with check (auth.uid() = id);

create or replace function public.handle_new_crof_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare requested_username text;
begin
  requested_username := trim(coalesce(new.raw_user_meta_data ->> 'username', ''));
  if requested_username !~ '^[A-Za-z0-9._-]{3,24}$' then
    requested_username := 'Membre-' || left(replace(new.id::text, '-', ''), 8);
  end if;
  insert into public.profiles (id, username)
  values (new.id, requested_username)
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created_crof on auth.users;
create trigger on_auth_user_created_crof after insert on auth.users
for each row execute procedure public.handle_new_crof_user();

insert into public.profiles (id, username)
select u.id,
  case when coalesce(u.raw_user_meta_data ->> 'username', '') ~ '^[A-Za-z0-9._-]{3,24}$'
    then u.raw_user_meta_data ->> 'username'
    else 'Membre-' || left(replace(u.id::text, '-', ''), 8) end
from auth.users u
on conflict (id) do nothing;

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

-- Les anciennes règles DELETE permissives sont supprimées avant la règle admin.
do $$
declare policy_row record;
begin
  for policy_row in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'posts' and cmd = 'DELETE'
  loop
    execute format('drop policy if exists %I on public.posts', policy_row.policyname);
  end loop;
end;
$$;
create policy "Seul Tony peut supprimer les annonces"
  on public.posts for delete to authenticated
  using (exists (
    select 1 from public.profiles
    where public.profiles.id = (select auth.uid())
      and lower(public.profiles.username) = 'tony'
  ));

-- Droits SQL : la sécurité des suppressions reste contrôlée par RLS ci-dessus.
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.posts to authenticated;
grant select, update on table public.profiles to authenticated;

do $
begin
  alter publication supabase_realtime add table public.posts;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;
