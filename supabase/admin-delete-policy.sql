-- CROF : réserver la suppression des blogs/annonces au compte administrateur Tony.
-- À exécuter dans Supabase > SQL Editor après avoir vérifié que le compte administrateur
-- possède bien le pseudo Tony dans public.profiles.
--
-- La vérification utilise auth.uid() et le profil lié au compte connecté :
-- changer le pseudo affiché dans la page ne donne donc aucun droit supplémentaire.

alter table public.posts enable row level security;

-- Supprime toute ancienne règle DELETE permissive : les politiques RLS permissives
-- sont combinées avec OR, donc une ancienne règle ouverte annulerait la protection.
do $$
declare
  policy_row record;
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
  on public.posts
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.profiles
      where public.profiles.id = (select auth.uid())
        and lower(public.profiles.username) = 'tony'
    )
  );
