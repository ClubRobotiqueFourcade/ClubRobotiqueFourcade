-- À exécuter UNE FOIS, après publication du nouveau code et sauvegarde des articles locaux.
-- Arrêt volontaire si la table existe déjà : aucune table existante n'est modifiée.
begin;
create table public.posts (
  id text primary key,
  data jsonb not null,
  created_at timestamptz not null default now(),
  constraint crof_post_id_matches check (jsonb_typeof(data) = 'object' and coalesce(data->>'id' = id, false))
);
create table public.crof_deleted_post_ids (id text primary key);
alter table public.posts enable row level security;
alter table public.crof_deleted_post_ids enable row level security;
revoke all on public.posts, public.crof_deleted_post_ids from public, anon, authenticated;
grant select, insert on public.posts to authenticated;

create function public.crof_is_admin() returns boolean language sql stable security definer
set search_path = '' as $$
  select exists (select 1 from auth.users
    where id = auth.uid() and lower(email) = 'robotique.fourcade@gmail.com' and email_confirmed_at is not null);
$$;
revoke all on function public.crof_is_admin() from public, anon;
grant execute on function public.crof_is_admin() to authenticated;

create function public.crof_id_available(post_id text) returns boolean language sql stable security definer
set search_path = '' as $$
  select not exists (select 1 from public.crof_deleted_post_ids where id = post_id);
$$;
revoke all on function public.crof_id_available(text) from public, anon;
grant execute on function public.crof_id_available(text) to authenticated;

create policy "Lecture par les membres" on public.posts for select to authenticated using (true);
create policy "Publication par les membres" on public.posts for insert to authenticated
  with check (public.crof_id_available(id));

create function public.crof_remember_deleted_post() returns trigger language plpgsql security definer
set search_path = '' as $$
begin
  insert into public.crof_deleted_post_ids(id) values (old.id) on conflict (id) do nothing;
  return old;
end;
$$;
revoke all on function public.crof_remember_deleted_post() from public, anon, authenticated;
create trigger crof_post_delete before delete on public.posts for each row execute function public.crof_remember_deleted_post();

-- La suppression directe est interdite à tous les clients, y compris les anciennes versions.
-- Cette fonction exige explicitement le compte administrateur.
create function public.crof_delete_posts(post_ids text[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare deleted_count integer;
begin
  if not public.crof_is_admin() then raise exception 'Administrateur requis'; end if;
  if post_ids is null or cardinality(post_ids) = 0 then raise exception 'Identifiants requis'; end if;
  delete from public.posts where id = any(post_ids);
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;
revoke all on function public.crof_delete_posts(text[]) from public, anon;
grant execute on function public.crof_delete_posts(text[]) to authenticated;

-- Import uniquement depuis le navigateur de l'administrateur ; jamais d'écrasement.
create function public.crof_import_post(post_id text, post_data jsonb) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not public.crof_is_admin() then raise exception 'Administrateur requis'; end if;
  if post_id is null or post_id = '' or jsonb_typeof(post_data) <> 'object'
    or coalesce(post_data->>'id' = post_id, false) = false then
    raise exception 'Article invalide';
  end if;
  if not public.crof_id_available(post_id) then return 'deleted'; end if;
  insert into public.posts(id, data) values (post_id, post_data) on conflict (id) do nothing;
  return 'ok';
end;
$$;
revoke all on function public.crof_import_post(text, jsonb) from public, anon;
grant execute on function public.crof_import_post(text, jsonb) to authenticated;

-- Ajout atomique d'une information sans autoriser la modification ou suppression d'un article.
create function public.crof_add_post_info(post_id text, info jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if jsonb_typeof(info) <> 'object' or length(coalesce(info->>'detail','')) = 0 then raise exception 'Information invalide'; end if;
  update public.posts set data = jsonb_set(data, '{infos}',
    (case when jsonb_typeof(data->'infos') = 'array' then data->'infos' else '[]'::jsonb end) || jsonb_build_array(info), true)
    where id = post_id;
  if not found then raise exception 'Article introuvable'; end if;
end;
$$;
revoke all on function public.crof_add_post_info(text, jsonb) from public, anon;
grant execute on function public.crof_add_post_info(text, jsonb) to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.posts;
exception when duplicate_object then null;
end $$;
commit;
