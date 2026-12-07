-- CROF : profils publics pour afficher tous les comptes dans la rubrique « Membres ».
-- À exécuter une seule fois dans Supabase > SQL Editor.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  created_at timestamptz not null default now(),
  constraint profiles_username_length check (char_length(username) between 3 and 24)
);

alter table public.profiles enable row level security;

drop policy if exists "Les profils sont visibles par tous" on public.profiles;
create policy "Les profils sont visibles par tous"
  on public.profiles for select
  using (true);

drop policy if exists "Un membre modifie son propre profil" on public.profiles;
create policy "Un membre modifie son propre profil"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Le profil est créé automatiquement à l'inscription, même si la confirmation
-- de l'adresse e-mail est activée dans Supabase Auth.
create or replace function public.handle_new_crof_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_username text;
begin
  requested_username := trim(coalesce(new.raw_user_meta_data ->> 'username', ''));
  if char_length(requested_username) < 3 or char_length(requested_username) > 24 then
    requested_username := 'Membre-' || left(new.id::text, 8);
  end if;

  insert into public.profiles (id, username)
  values (new.id, requested_username)
  on conflict (id) do update set username = excluded.username;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_crof on auth.users;
create trigger on_auth_user_created_crof
  after insert on auth.users
  for each row execute procedure public.handle_new_crof_user();

-- Active les notifications temps réel pour que la liste se mette à jour sans recharger.
do $$
begin
  alter publication supabase_realtime add table public.profiles;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;
