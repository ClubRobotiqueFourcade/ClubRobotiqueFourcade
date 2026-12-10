do $$
begin
  if to_regclass('public.posts') is null then
    raise exception 'Create the public.posts table before this migration.';
  end if;
end;
$$;

-- Keep attachment bytes in the existing row for compatibility, but omit them
-- from feed responses. Clients fetch the bytes only when a visitor opens a file.
create index if not exists posts_created_at_id_desc_idx
  on public.posts (created_at desc, id desc);

create or replace function public.strip_post_payload(p_data jsonb)
returns jsonb
language sql
immutable
parallel safe
security invoker
set search_path = pg_catalog, public
as $$
  select case
    when lower(coalesce(p_data ->> 'coverImage', '')) like 'data:image/%' then
      jsonb_set(p_data #- '{fichier,dataUrl}' #- '{coverImage}', '{coverImageDeferred}', 'true'::jsonb, true)
    else p_data #- '{fichier,dataUrl}'
  end;
$$;

create or replace function public.get_posts_page(
  p_offset integer default 0,
  p_limit integer default 5,
  p_after timestamptz default null
)
returns table (
  id text,
  data jsonb,
  created_at timestamptz
)
language plpgsql
stable
security invoker
set search_path = pg_catalog, public
as $$
begin
  if p_after is null then
    return query
    select post.id::text, public.strip_post_payload(to_jsonb(post.data)), post.created_at
    from public.posts as post
    order by post.created_at desc, post.id desc
    offset greatest(coalesce(p_offset, 0), 0)
    limit greatest(1, least(coalesce(p_limit, 5), 20));
  else
    return query
    select post.id::text, public.strip_post_payload(to_jsonb(post.data)), post.created_at
    from public.posts as post
    where post.created_at > p_after
    order by post.created_at asc, post.id asc
    limit greatest(1, least(coalesce(p_limit, 5), 20));
  end if;
end;
$$;

create or replace function public.get_post_attachment(p_post_id text)
returns jsonb
language sql
stable
security invoker
set search_path = pg_catalog, public
as $$
  select to_jsonb(post.data) -> 'fichier'
  from public.posts as post
  where post.id::text = p_post_id
  limit 1;
$$;

create or replace function public.get_post_cover_image(p_post_id text)
returns text
language sql
stable
security invoker
set search_path = pg_catalog, public
as $$
  select to_jsonb(post.data) ->> 'coverImage'
  from public.posts as post
  where post.id::text = p_post_id
  limit 1;
$$;

create or replace function public.get_post_feed_item(p_post_id text)
returns table (
  id text,
  data jsonb,
  created_at timestamptz
)
language sql
stable
security invoker
set search_path = pg_catalog, public
as $$
  select post.id::text, public.strip_post_payload(to_jsonb(post.data)), post.created_at
  from public.posts as post
  where post.id::text = p_post_id
  limit 1;
$$;

-- Realtime carries only a short event record instead of broadcasting the full
-- post JSON (which can include megabytes of embedded attachment data).
create table if not exists public.post_feed_events (
  post_id text primary key,
  operation text not null check (operation in ('insert', 'update', 'delete')),
  updated_at timestamptz not null default now()
);

alter table public.post_feed_events enable row level security;
grant select on public.post_feed_events to anon, authenticated;
revoke insert, update, delete on public.post_feed_events from public, anon, authenticated;
drop policy if exists post_feed_events_public_read on public.post_feed_events;
create policy post_feed_events_public_read
  on public.post_feed_events
  for select
  to anon, authenticated
  using (true);

create or replace function public.capture_post_feed_event()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  event_post_id text;
  event_operation text;
begin
  if tg_op = 'DELETE' then
    event_post_id := old.id::text;
    event_operation := 'delete';
  else
    event_post_id := new.id::text;
    event_operation := lower(tg_op);
  end if;

  insert into public.post_feed_events (post_id, operation, updated_at)
  values (event_post_id, event_operation, clock_timestamp())
  on conflict (post_id) do update
    set operation = excluded.operation,
        updated_at = excluded.updated_at;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists posts_capture_feed_event on public.posts;
create trigger posts_capture_feed_event
  after insert or update or delete on public.posts
  for each row execute function public.capture_post_feed_event();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'post_feed_events'
    ) then
    execute 'alter publication supabase_realtime add table public.post_feed_events';
  end if;
end;
$$;

revoke all on function public.get_posts_page(integer, integer, timestamptz) from public;
grant execute on function public.get_posts_page(integer, integer, timestamptz) to anon, authenticated;
revoke all on function public.get_post_attachment(text) from public;
grant execute on function public.get_post_attachment(text) to anon, authenticated;
revoke all on function public.get_post_feed_item(text) from public;
grant execute on function public.get_post_feed_item(text) to anon, authenticated;
revoke all on function public.capture_post_feed_event() from public, anon, authenticated;
revoke all on function public.strip_post_payload(jsonb) from public;
grant execute on function public.strip_post_payload(jsonb) to anon, authenticated;
revoke all on function public.get_post_cover_image(text) from public;
grant execute on function public.get_post_cover_image(text) to anon, authenticated;
