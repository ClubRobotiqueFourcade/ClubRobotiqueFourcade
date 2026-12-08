-- CROF : profils publics pour afficher tous les comptes dans la rubrique « Membres ».
-- À exécuter une seule fois dans Supabase > SQL Editor.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  created_at timestamptz not null default now(),
  constraint profiles_username_length check (char_length(username) between 3 and 24),
  constraint profiles_username_format check (username ~ '^[A-Za-z0-9._-]{3,24}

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
)
);

create unique index if not exists profiles_username_lower_unique on public.profiles (lower(username));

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


-- Migration de l'ancienne connexion par e-mail vers une connexion par pseudo.
-- Les adresses précédentes sont remplacées par un alias interne non distribuable.
-- Les comptes et mots de passe existants sont conservés.
update auth.users u
set email = lower(p.username) || '@login.crof.invalid',
    email_confirmed_at = coalesce(u.email_confirmed_at, now()),
    raw_user_meta_data = coalesce(u.raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('username', p.username),
    updated_at = now()
from public.profiles p
where p.id = u.id
  and u.email is distinct from lower(p.username) || '@login.crof.invalid';
