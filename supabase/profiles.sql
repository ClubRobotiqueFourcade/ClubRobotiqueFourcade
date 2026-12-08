-- CROF : création et réparation des profils des membres.
-- À exécuter dans Supabase > SQL Editor.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  created_at timestamptz not null default now(),
  constraint profiles_username_length check (char_length(username) between 3 and 24),
  constraint profiles_username_format check (username ~ '^[A-Za-z0-9._-]{3,24}$')
);

-- Corrige les pseudos en double avant de creer l'index unique.
-- Le premier compte conserve son pseudo ; les autres recoivent un pseudo provisoire.
with duplicates as (
  select id,
         row_number() over (
           partition by lower(username)
           order by created_at asc nulls last, id asc
         ) as position
  from public.profiles
)
update public.profiles p
set username = 'Membre-' || left(replace(p.id::text, '-', ''), 8)
from duplicates d
where p.id = d.id
  and d.position > 1;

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
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_username text;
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
create trigger on_auth_user_created_crof
  after insert on auth.users
  for each row execute procedure public.handle_new_crof_user();

-- Ajoute les comptes existants sans recreer de pseudos en double.
with candidates as (
  select
    u.id,
    case
      when coalesce(u.raw_user_meta_data ->> 'username', '') ~ '^[A-Za-z0-9._-]{3,24}$'
        then trim(u.raw_user_meta_data ->> 'username')
      else 'M-' || left(replace(u.id::text, '-', ''), 8)
    end as desired_username
  from auth.users u
  left join public.profiles p on p.id = u.id
  where p.id is null
),
ranked as (
  select
    id,
    desired_username,
    row_number() over (
      partition by lower(desired_username)
      order by id
    ) as duplicate_number
  from candidates
)
insert into public.profiles (id, username)
select
  id,
  case
    when duplicate_number = 1 then desired_username
    else 'M-' || left(replace(id::text, '-', ''), 8)
  end
from ranked
on conflict (id) do nothing;

do $$
begin
  alter publication supabase_realtime add table public.profiles;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;
