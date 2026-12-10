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
    select post.id::text, to_jsonb(post.data) #- '{fichier,dataUrl}', post.created_at
    from public.posts as post
    order by post.created_at desc, post.id desc
    offset greatest(coalesce(p_offset, 0), 0)
    limit greatest(1, least(coalesce(p_limit, 5), 20));
  else
    return query
    select post.id::text, to_jsonb(post.data) #- '{fichier,dataUrl}', post.created_at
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

revoke all on function public.get_posts_page(integer, integer, timestamptz) from public;
grant execute on function public.get_posts_page(integer, integer, timestamptz) to anon, authenticated;
revoke all on function public.get_post_attachment(text) from public;
grant execute on function public.get_post_attachment(text) to anon, authenticated;
