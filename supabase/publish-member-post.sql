-- À exécuter une fois dans Supabase > SQL Editor.
create or replace function public.publish_member_post(
  p_username text,
  p_post_id text,
  p_data jsonb
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  normalized_username text;
  data_column_type text;
begin
  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    raise exception 'Post data must be a JSON object.' using errcode = '22023';
  end if;
  if p_post_id is null or p_post_id !~ '^actu-[0-9a-f]{64}$'
    or p_data ->> 'id' is distinct from p_post_id then
    raise exception 'Post identifier is invalid.' using errcode = '22023';
  end if;

  normalized_username := public.register_member_name(p_username);
  if lower(btrim(coalesce(p_data ->> 'membre', ''))) <> normalized_username then
    raise exception 'Post member does not match the registered name.' using errcode = '22023';
  end if;

  select format_type(attribute.atttypid, attribute.atttypmod)
  into data_column_type
  from pg_attribute as attribute
  where attribute.attrelid = 'public.posts'::regclass
    and attribute.attname = 'data'
    and not attribute.attisdropped;

  if data_column_type = 'jsonb' then
    insert into public.posts (id, data) values (p_post_id, p_data);
  elsif data_column_type = 'json' then
    insert into public.posts (id, data) values (p_post_id, p_data::json);
  else
    raise exception 'Unsupported type for public.posts.data: %', data_column_type;
  end if;

  return p_post_id;
end;
$$;

revoke all on function public.publish_member_post(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.publish_member_post(text, text, jsonb) to anon, authenticated;
