# Contribuer à Ecampus

Ce guide explique comment une modification arrive jusqu'à la production, et comment faire les changements les plus courants sans rien oublier. L'installation est décrite dans le [README](README.md#installation-locale).

## 1. Circuit d'une modification

```
branche → commits → pull request → CI + revue IA + approbation → merge sur main → déploiement automatique
```

1. **Créer une branche** depuis `main` à jour :
   ```bash
   git switch main && git pull
   git switch -c feat/ma-fonctionnalite
   ```
   Préfixes recommandés : `feat/`, `fix/`, `docs/`, `ci/`, `chore/`.
2. **Vérifier en local** avant de pousser :
   ```bash
   cd Ecampus-Backend && ./mvnw test           # Supabase local démarré
   cd Ecampus-Frontend && npm run lint && npm run build
   ```
3. **Pousser et ouvrir une pull request** vers `main` :
   ```bash
   git push -u origin feat/ma-fonctionnalite
   gh pr create --base main          # ou depuis la page GitHub du dépôt
   ```
4. **Attendre les vérifications.** `main` est protégée par le ruleset *Ci-Cd* :

   | Règle | Détail |
   | --- | --- |
   | Pull request obligatoire | Aucun push direct sur `main` |
   | 1 approbation | Par un autre membre que l'auteur de la PR |
   | 4 jobs de CI au vert | `Détecter les changements`, `Backend (tests Spring Boot)`, `Frontend (lint + build)`, `Images Docker`. Un job sans rapport avec les fichiers modifiés est sauté, ce qui compte comme réussi |
   | Historique protégé | Ni push forcé ni suppression de `main` |

   La **revue IA** (Gemini, [`.github/workflows/ai-review.yaml`](.github/workflows/ai-review.yaml)) commente la PR : sécurité, requêtes N+1, bugs probables, tests manquants. Elle ne bloque jamais le merge. Elle ignore les brouillons et les PR de Dependabot.
5. **Merger.** Le merge lance [`cd.yaml`](.github/workflows/cd.yaml) : CI, migrations sur Supabase cloud, image du backend sur Render, puis front sur Cloudflare Pages. Suivez-le dans l'onglet **Actions**.

> [!WARNING]
> **Merger, c'est mettre en production**, y compris les migrations de base. Une migration appliquée en production ne s'annule pas toute seule.

### Annuler une mise en production

- **Code** : bouton **Revert** sur la PR fautive dans GitHub, puis merger la PR de revert. Le CD redéploie la version précédente. En urgence, Render permet aussi de revenir à un déploiement précédent (**Events → Rollback**) : la prochaine mise en production l'écrasera.
- **Base de données** : écrire une **nouvelle** migration qui défait la précédente. Ne jamais modifier ni supprimer une migration déjà appliquée.
- **Relancer un déploiement** sans nouveau commit : **Actions → CD → Re-run jobs**.

## 2. Recettes

### Modifier le schéma de la base

1. Créer une migration ; ne jamais modifier une migration existante :
   ```bash
   npx supabase migration new ajout_colonne_x     # crée supabase/migrations/<horodatage>_ajout_colonne_x.sql
   ```
2. Écrire le SQL, avec les contraintes `CHECK` et les index utiles (voir le [schéma](Docs-Ecampus/Base%20de%20donne%CC%81es%20%E2%80%93%20sche%CC%81ma%20v2.md)).
3. L'appliquer en local : `npx supabase db reset` (efface les données locales et recharge le seed).
4. Mettre à jour l'entité JPA dans `model/`. Hibernate est en `ddl-auto: validate` : si l'entité et la table diffèrent, le backend refuse de démarrer, en local comme en CI.
5. Ajouter ou adapter un test dans `repository/` (`@DataJpaTest`, sur la base locale).
6. Mettre à jour le tableau des migrations en haut du [document du schéma](Docs-Ecampus/Base%20de%20donne%CC%81es%20%E2%80%93%20sche%CC%81ma%20v2.md) et, si besoin, `seed.sql`.

La migration est appliquée en production au merge, avant le déploiement du backend.

### Ajouter une route à l'API

1. **DTO** dans `dto/` (des `record` avec les annotations de validation `@NotBlank`, `@Size`…).
2. **Logique** dans `service/` : c'est là que vivent les règles métier et les vérifications de droits fines (auteur, rôle relu en base). Lever une `ApiException` avec le bon code HTTP : `GlobalExceptionHandler` la transforme en réponse RFC 9457.
3. **Route** dans `controller/`. Pour la réserver aux administrateurs : `@PreAuthorize("hasAnyRole('ADMIN', 'SUPERADMIN')")`. Toute route exige un jeton par défaut ; une route **publique** doit être ajoutée explicitement dans `config/SecurityConfig.java`.
4. **Tests** : règles métier dans `service/*ServiceTest` (Mockito, sans base), règles d'accès dans `controller/AuthSecurityTest`.
5. **Front** : une fonction dans `Ecampus-Frontend/src/api/` qui appelle `apiFetch("/api/…")`. Le jeton est ajouté automatiquement.
6. **Documentation** : tableau des routes du [README](README.md#données-api-et-base).

### Ajouter une variable d'environnement

| Où | Quoi |
| --- | --- |
| `Ecampus-Backend/src/main/resources/application.yaml` | `${MA_VARIABLE:valeur-par-défaut}` ; pas de secret en dur |
| [`.env.example`](.env.example) | La variable, commentée, pour le développement |
| [`.env.prod.example`](.env.prod.example) | La variable, commentée, pour la production |
| `docker-compose.yaml` | Seulement si la valeur doit différer dans Docker (le `.env` est déjà transmis au conteneur) |
| Render → **Environment** | La vraie valeur de production |
| [`Deploiement.md`](Docs-Ecampus/Deploiement.md) §3 | Une ligne dans le tableau |
| `.github/workflows/ci.yaml` | Seulement si le backend refuse de démarrer sans elle pendant les tests |

Pour le front, une variable `VITE_*` est lue **au build** : l'ajouter à `Ecampus-Frontend/.env.example`, et dans l'étape de build de `cd.yaml` pour la production. Une variable du relais Cloudflare (comme `BACKEND_URL`) se règle dans le projet Pages : voir [`Ecampus-Frontend/.env.prod.example`](Ecampus-Frontend/.env.prod.example).

### Ajouter un modèle d'affichage (carte)

Voir [ARCHITECTURE-FRONTEND.md, « Créer un nouveau template »](Ecampus-Frontend/docs/ARCHITECTURE-FRONTEND.md#créer-un-nouveau-template-nouvelle-carte) : un composant React, une entrée dans `registry.ts` et une nouvelle migration qui insère la ligne dans `templates`.

### Mises à jour Dependabot

Dependabot ouvre chaque mois des PR groupées (Maven, npm, Docker, GitHub Actions). Elles passent par la même CI et doivent être approuvées comme les autres. Une montée de **version majeure** (par exemple une nouvelle image `node`) mérite un essai en local avant le merge : la CI ne teste pas tout.

## 3. Conventions

- **Langue** : code (classes, méthodes) en anglais ou en français selon le module existant ; commentaires et documentation en français.
- **Secrets** : jamais dans le code ni dans git. Seuls les modèles `*.example` sont versionnés ; `.gitignore` ignore tous les autres `.env*`.
- **Migrations** : une migration appliquée n'est jamais modifiée.
- **Documentation** : une modification qui change une commande, une route, une variable ou un comportement visible met à jour le README ou le document concerné dans la même PR.
