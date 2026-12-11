# Déploiement en production

Front et relais `/api/*` sur **Cloudflare Pages**, backend sur **Render** (offre gratuite), base et Storage sur **Supabase cloud**. Chaque merge sur `main` lance [`.github/workflows/cd.yaml`](../.github/workflows/cd.yaml) :

```
CI → migrations (Supabase) → backend (image GHCR + Render) → frontend (Cloudflare Pages)
```

Chaque étape ne démarre que si la précédente a réussi. Le job backend attend que `/api/health` renvoie le commit déployé, avec la base joignable (10 min maximum).

Ce fichier liste ce qu'il faut créer et renseigner dans chaque service. Tout se fait sans carte bancaire.

**Ordre du tout premier déploiement.** Render ne peut créer le service que si l'image existe déjà :

1. Ajouter le secret `SUPABASE_DB_URL` (section 5), puis merger sur `main`. Le CD applique les migrations, publie l'image, puis s'arrête volontairement à « Vérifier la configuration Render ».
2. Rendre l'image publique (section 2), créer le service Render (section 3) et le projet Cloudflare (section 4).
3. Ajouter les autres secrets et variables (section 5), puis **Actions → CD → Re-run failed jobs**.

## 1. Supabase

1. Créez un projet dans la région **Francfort** (`eu-central-1`), la même que Render.
2. Bouton **Connect** → **Session pooler** : copiez l'URI. Elle a la forme `postgresql://postgres.<ref>:<mot de passe>@aws-N-eu-central-1.pooler.supabase.com:5432/postgres`.
   Si le mot de passe contient des caractères spéciaux, encodez-les dans l'URI, ou choisissez un mot de passe sans caractères spéciaux.
3. Appliquez les migrations une première fois, depuis la racine du projet :
   ```bash
   npx supabase db push --remote="<URI du session pooler>" --yes
   ```
   `seed.sql` n'est pas appliqué. La migration crée aussi le bucket `annonces`.
   L'ancienne option `--db-url` marche encore, mais elle est obsolète et disparaîtra en v4.
4. Dans **Project Settings → API**, notez l'URL du projet (`https://<ref>.supabase.co`) et la clé **service_role**, qui est secrète. Elles servent au Storage (section 3).

## 2. Image Docker (GHCR)

Le premier passage du CD publie `ghcr.io/near1807/ecampus-backend:latest`, et la même image taguée avec le commit.

Une image GHCR est **privée** par défaut et Render ne peut alors pas la télécharger. Passez-la en public : **github.com/Near1807 → Packages → ecampus-backend → Package settings → Change visibility → Public**. L'autre solution est d'ajouter un *registry credential* dans Render, avec un token GitHub qui a le droit `read:packages`.

## 3. Render

1. **New → Web Service → Existing image** : `ghcr.io/near1807/ecampus-backend:latest`, région **Frankfurt**, instance **Free**.
   L'image doit déjà exister et être publique : voir l'ordre du premier déploiement, en haut de ce fichier.
2. **Settings → Health Check Path** : `/api/health`.
3. **Settings → Deploy Hook** : copiez l'URL dans le secret GitHub `RENDER_DEPLOY_HOOK` (section 5).
4. **Environment** : renseignez ces variables.

| Variable | Valeur |
| --- | --- |
| `SPRING_PROFILES_ACTIVE` | `prod`. `application.yaml` active `dev` par défaut, ce qui lancerait l'envoi des mails de test au démarrage. |
| `PORT` | `8080` : le port sur lequel Render envoie le trafic. |
| `JAVA_TOOL_OPTIONS` | `-XX:MaxRAMPercentage=75` |
| `SPRING_DATASOURCE_URL` | `jdbc:postgresql://aws-N-eu-central-1.pooler.supabase.com:5432/postgres` : même hôte que le session pooler, sans identifiants. |
| `SPRING_DATASOURCE_USERNAME` | `postgres.<ref>` |
| `SPRING_DATASOURCE_PASSWORD` | Mot de passe de la base |
| `ECAMPUS_JWT_SECRET` | **Obligatoire**, sinon le backend refuse de démarrer : `openssl rand -base64 48` |
| `ECAMPUS_SUPERADMIN_MAIL`, `ECAMPUS_SUPERADMIN_PASSWORD` | Premier compte superadmin |
| `SUPABASE_URL`, `SUPABASE_PUBLIC_URL` | `https://<ref>.supabase.co` |
| `SUPABASE_SERVICE_KEY` | Clé `service_role` (secrète) |
| `SPRINGDOC_APIDOCS_ENABLED`, `SPRINGDOC_SWAGGERUI_ENABLED` | `false` |

Ne définissez pas `ECAMPUS_VERSION` sur Render : l'image la fixe au commit, et le CD attend cette valeur sur `/api/health`. Les variables `MAIL_*` sont inutiles (section 7).

Mesuré avec les limites de l'offre gratuite (512 Mo, 0,1 CPU) : environ **2 minutes** de démarrage et environ **300 Mo** de mémoire.

## 4. Cloudflare Pages

1. Créez le projet une seule fois :
   ```bash
   npx wrangler@4 login
   npx wrangler@4 pages project create <nom> --production-branch=main
   ```
2. **Projet → Settings → Variables and Secrets** (Production) : `BACKEND_URL` = `https://<service>.onrender.com`. Le relais `Ecampus-Frontend/functions/api/[[path]].ts` lit cette variable. Une modification ne s'applique qu'au déploiement suivant.
3. **My Profile → API Tokens → Create Token** : jeton personnalisé avec la permission *Account → Cloudflare Pages → Edit*. Notez aussi l'**Account ID**, visible sur la page d'accueil du compte.

Le CD construit le front avec `VITE_USE_MOCK=false`. Pour un déploiement manuel, faites de même (`VITE_USE_MOCK=false npm run build`), sinon le site reste en mode démo et affiche les données fictives de `src/data/`.

## 5. GitHub

Dans **Settings → Secrets and variables → Actions** :

| Secret | Contenu |
| --- | --- |
| `SUPABASE_DB_URL` | URI du session pooler (section 1) |
| `RENDER_DEPLOY_HOOK` | URL du deploy hook Render |
| `CLOUDFLARE_API_TOKEN` | Jeton Cloudflare (section 4) |
| `CLOUDFLARE_ACCOUNT_ID` | Account ID Cloudflare |

| Variable (onglet *Variables*) | Contenu |
| --- | --- |
| `RENDER_BACKEND_URL` | `https://<service>.onrender.com`, sans `/` final |
| `CLOUDFLARE_PAGES_PROJECT` | Nom du projet Pages |

Il n'y a rien à créer pour GHCR : le CD utilise le `GITHUB_TOKEN` fourni automatiquement. Si un secret manque, le job concerné s'arrête dès le début avec un message qui le nomme.

## 6. Surveillance

Configurez un `GET https://<service>.onrender.com/api/health` dans UptimeRobot toutes les **5 minutes** et, en secours, dans cron-job.org toutes les **10 minutes**, avec une alerte e-mail vers le compte d'équipe. Ce ping garde Render éveillé, et sa requête en base garde Supabase actif.

`/api/health` répond :
- `200` avec `{"status":"UP","database":"UP","version":"<commit>"}` quand tout va bien ;
- `503` si la base ne répond pas, ce qui déclenche l'alerte.

## 7. ⚠️ Mails en production : à décider

Depuis septembre 2025, l'offre gratuite de Render **bloque le SMTP sortant** (ports 25, 465 et 587). Les mails envoyés par `EmailService.sendEmail`, dont le code de double authentification, ne partiront donc pas. Pour un utilisateur qui a la 2FA activée, le login répond `503` (« Impossible d'envoyer le code »).

Aujourd'hui, les comptes sont créés avec la 2FA **désactivée** : `User.twoFactorEnabled = false` est envoyé à l'insertion, donc la valeur par défaut `TRUE` de la migration ne s'applique pas. La connexion fonctionne donc.

Options pour que les mails marchent :
- passer par une API HTTP (port 443, non bloqué). Resend est déjà dans le code (`sendResend`), mais sans domaine vérifié, il n'envoie qu'à l'adresse du compte Resend ;
- ou garder la 2FA désactivée en production pour la démo.
