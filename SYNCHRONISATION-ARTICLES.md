# Synchronisation des articles

Cette branche prépare le stockage des articles dans Supabase. Les membres connectés peuvent consulter et publier des articles ainsi qu'ajouter des informations. Seul le compte Supabase confirmé `robotique.fourcade@gmail.com` peut supprimer des articles. L'autorisation est vérifiée par la base, pas seulement dans l'interface.

## Mise en place — à faire dans l'ordre

1. Conserver les données du navigateur qui contient les articles : ne pas vider le stockage ou les données de navigation.
2. Exécuter une seule fois `supabase/posts.sql` dans le SQL Editor du projet Supabase du site. Le script s'arrête si `public.posts` existe déjà : il ne faut pas supprimer une table existante pour le relancer. La suppression directe est interdite, même aux anciennes versions du site.
3. Déployer cette branche. Ensuite, sur l'ordinateur qui contient les articles, ouvrir le site avec le même navigateur et se connecter avec le compte administrateur. Les articles locaux sont importés sans effacer ni écraser ceux présents en ligne ; les données locales d'origine sont conservées. Un message signale une erreur d'import.
4. Vérifier que chaque article et ses images sont présents. Un fichier joint conservé seulement en mémoire du navigateur (URL blob) ou déjà absent du stockage local ne peut pas être récupéré automatiquement.
5. Tester avec un second compte : consultation, publication et ajout d'information ; vérifier que la suppression est refusée, y compris par la base. Tester ensuite la suppression d'un article de test avec l'administrateur. Tester les mises à jour et la page de détail sur deux appareils.

Le site nécessite une connexion de membre pour consulter les articles. Ne pas placer de clé Supabase `service_role` dans le code du site. Si la mise en place échoue, ne pas effacer les données locales ; conserver les messages d'erreur pour diagnostic.
