# CROF — Club Robotique Fourcade

## Configuration de la liste des membres

La connexion et la création de compte utilisent Supabase Auth. Les comptes sont affichés dans la rubrique **Membres** de la barre latérale, avec mise à jour en temps réel.

### À faire une seule fois dans Supabase

1. Ouvrir le projet Supabase associé au site.
2. Aller dans **SQL Editor**.
3. Copier et exécuter le contenu de `supabase/profiles.sql`.
4. Dans **Authentication → URL Configuration**, vérifier que l'URL du site et les URL de redirection autorisées contiennent l'adresse de déploiement du site ainsi que `/login.html` si nécessaire.
5. Dans **Authentication → Providers → Email**, choisir si la confirmation des adresses e-mail doit être activée.

Le script SQL crée la table publique `profiles`, protège les accès avec RLS, crée automatiquement un profil à chaque inscription, importe les comptes Auth déjà présents et active les événements Realtime.

### Règles appliquées

- Pseudo obligatoire de 3 à 24 caractères.
- Mot de passe d'au moins 8 caractères.
- Les pseudos sont uniques.
- La liste des pseudos est lisible pour alimenter la rubrique Membres.
- Un membre ne peut modifier que son propre profil.
- La suppression d'un utilisateur Auth supprime automatiquement son profil grâce à la clé étrangère `ON DELETE CASCADE`.
- Ne jamais placer une clé `service_role` dans le code du site.

### Important pour la suppression d'un compte

La suppression d'un compte Auth doit être effectuée côté serveur (ou depuis le tableau de bord Supabase), jamais avec une clé privilégiée dans le navigateur. Quand un compte est supprimé de Supabase Auth, son profil disparaît automatiquement de la liste des membres.
