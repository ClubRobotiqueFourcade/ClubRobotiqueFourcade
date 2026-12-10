-- The site no longer calls this legacy RPC. Revoke its public execution right:
-- member names are public pseudonyms, so they cannot prove who owns a post.
revoke all on function public.update_member_post_tags(text, text, jsonb)
  from public, anon, authenticated;

-- Keep large cover images out of feed responses while telling clients to fetch
-- them only when their cards approach the viewport.
create or replace function public.strip_post_payload(p_data jsonb)
returns jsonb
language sql
immutable
parallel safe
security invoker
set search_path = pg_catalog, public
as $$
  select case
    when p_data is null then null
    when jsonb_typeof(p_data) <> 'object' then p_data
    else
      (p_data #- '{fichier,dataUrl}' #- '{coverImage}')
      || case
        when nullif(p_data ->> 'coverImage', '') is not null
          then jsonb_build_object('coverImageDeferred', true)
        else '{}'::jsonb
      end
  end;
$$;

revoke all on function public.strip_post_payload(jsonb) from public;
grant execute on function public.strip_post_payload(jsonb) to anon, authenticated;

notify pgrst, 'reload schema';
