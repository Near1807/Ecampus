# Déploiement en production

Front et relais `/api/*` sur **Cloudflare Pages**, backend sur **Render** (offre gratuite), base et Storage sur **Supabase cloud**. Chaque merge sur `main` lance [`.github/workflows/cd.yaml`](../.github/workflows/cd.yaml) :

```
CI → migrations (Supabase) → backend (image GHCR + Render) → frontend (Cloudflare Pages)
```

Chaque étape ne démarre que si la précédente a réussi. Le job backend attend que `/api/health` renvoie le commit déployé, avec la base joignable (10 min maximum).

Ce fichier liste ce qu'il faut créer et renseigner dans chaque service. Tout est gratuit, sauf le domaine d'envoi des e-mails `ecampus-news.be` (section 7). Pour déployer votre propre instance depuis un fork, voir la section 8.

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
4. **Environment** : renseignez ces variables. Elles sont toutes listées, avec un commentaire, dans [`.env.prod.example`](../.env.prod.example).

| Variable | Valeur |
| --- | --- |
| `SPRING_PROFILES_ACTIVE` | `prod`. `application.yaml` active `dev` par défaut, ce qui lancerait l'envoi des mails de test au démarrage. |
| `PORT` | `8080` : le port sur lequel Render envoie le trafic. |
| `JAVA_TOOL_OPTIONS` | `-XX:MaxRAMPercentage=75` |
| `SPRING_DATASOURCE_URL` | `jdbc:postgresql://aws-N-eu-central-1.pooler.supabase.com:5432/postgres?sslmode=require` : même hôte que le session pooler, au format JDBC et sans identifiants. Une URI `postgresql://…` fait échouer le démarrage (`'url' must start with "jdbc"`). |
| `SPRING_DATASOURCE_USERNAME` | `postgres.<ref>` |
| `SPRING_DATASOURCE_PASSWORD` | Mot de passe de la base |
| `ECAMPUS_JWT_SECRET` | **Obligatoire**, sinon le backend refuse de démarrer : `openssl rand -base64 48` |
| `ECAMPUS_SUPERADMIN_MAIL`, `ECAMPUS_SUPERADMIN_PASSWORD` | Premier compte superadmin |
| `SUPABASE_URL`, `SUPABASE_PUBLIC_URL` | `https://<ref>.supabase.co`, sans `/rest/v1` (sinon l'envoi de photo échoue avec `PGRST125`) |
| `SUPABASE_SERVICE_KEY` | Clé `service_role` (secrète) |
| `ReSend_API` | Clé API Resend (`re_…`) : **obligatoire** pour les codes 2FA (section 7) |
| `RESEND_FROM` | Adresse d'expédition, dans le domaine vérifié chez Resend. Par défaut `Ecampus <no-reply@ecampus-news.be>`, domaine de l'équipe d'origine : **obligatoire sur un fork** (section 8). |
| `SPRINGDOC_APIDOCS_ENABLED`, `SPRINGDOC_SWAGGERUI_ENABLED` | `false` |

Ne définissez pas `ECAMPUS_VERSION` sur Render : l'image la fixe au commit, et le CD attend cette valeur sur `/api/health`. Les variables `MAIL_*` et `RESEND_TEST_TO` sont inutiles (section 7).

Mesuré avec les limites de l'offre gratuite (512 Mo, 0,1 CPU) : environ **2 minutes** de démarrage et environ **300 Mo** de mémoire.

## 4. Cloudflare Pages

1. Créez le projet une seule fois :
   ```bash
   npx wrangler@4 login
   npx wrangler@4 pages project create <nom> --production-branch=main
   ```
2. **Projet → Settings → Variables and Secrets** (Production) : `BACKEND_URL` = `https://<service>.onrender.com` (aide-mémoire : [`Ecampus-Frontend/.env.prod.example`](../Ecampus-Frontend/.env.prod.example)). Le relais `Ecampus-Frontend/functions/api/[[path]].ts` lit cette variable. Une modification ne s'applique qu'au déploiement suivant.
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
| `GEMINI_API_KEY` | Clé gratuite Google AI Studio, pour la revue IA des PR ([`ai-review.yaml`](../.github/workflows/ai-review.yaml)) |

| Variable (onglet *Variables*) | Contenu |
| --- | --- |
| `RENDER_BACKEND_URL` | `https://<service>.onrender.com`, sans `/` final |
| `CLOUDFLARE_PAGES_PROJECT` | Nom du projet Pages |
| `GEMINI_MODEL` | Modèle Gemini « Flash » avec quota gratuit, pour la revue IA |

Sans `GEMINI_API_KEY`, seule la revue IA échoue : elle ne bloque jamais un merge et ne fait pas partie des vérifications obligatoires de `main`.

Il n'y a rien à créer pour GHCR : le CD utilise le `GITHUB_TOKEN` fourni automatiquement. Si un secret manque, le job concerné s'arrête dès le début avec un message qui le nomme.

## 6. Surveillance

Configurez un `GET https://<service>.onrender.com/api/health` dans UptimeRobot toutes les **5 minutes** et, en secours, dans cron-job.org toutes les **10 minutes**, avec une alerte e-mail vers le compte d'équipe. Ce ping garde Render éveillé, et sa requête en base garde Supabase actif.

`/api/health` répond :
- `200` avec `{"status":"UP","database":"UP","version":"<commit>"}` quand tout va bien ;
- `503` si la base ne répond pas, ce qui déclenche l'alerte.

## 7. Mails en production : Resend

Depuis septembre 2025, l'offre gratuite de Render **bloque le SMTP sortant** (ports 25, 465 et 587). Les e-mails passent donc par l'**API HTTP de Resend** (port 443) : dès que `ReSend_API` est défini, `EmailService` l'utilise à la place du SMTP.

- **Domaine d'envoi** : `ecampus-news.be`, vérifié chez Resend (sur un fork, le vôtre : section 8). Ses enregistrements DNS (DKIM `resend._domainkey`, sous-domaine `send`, DMARC) sont chez Infomaniak, le registraire du domaine. Le site, lui, reste sur Cloudflare Pages : le domaine ne sert qu'à envoyer les e-mails.
- **Expéditeur** : `RESEND_FROM`, par défaut `Ecampus <no-reply@ecampus-news.be>`. Une adresse hors du domaine vérifié est refusée par Resend.
- **2FA activée par défaut** : tout compte créé (inscription ou création par un admin) a `twoFactorEnabled = true`. Le superadmin du démarrage aussi : son `ECAMPUS_SUPERADMIN_MAIL` doit être une vraie boîte.
- **Si l'envoi échoue** (clé absente ou invalide, domaine non vérifié), le login d'un compte avec 2FA répond `503` (« Impossible d'envoyer le code »). Vérifiez d'abord `ReSend_API` et `RESEND_FROM` sur Render, puis les logs Resend.
- **Quota gratuit** : 100 e-mails par jour et 3 000 par mois. Un login avec 2FA en consomme un.
- **Codes gardés en mémoire** : valables 5 minutes. Un redémarrage de Render, par exemple un réveil après mise en veille ou un déploiement, les efface : l'utilisateur se reconnecte simplement pour en recevoir un nouveau.

## 8. Reprendre le projet sur ses propres comptes

Le dépôt est fait pour être **forké** : une nouvelle équipe déploie sa propre production sur ses propres comptes, sans rien demander à l'équipe d'origine. Aucun compte ni secret n'est transmis.

| Service | Rôle | Offre | Section |
| --- | --- | --- | --- |
| GitHub (fork du dépôt) | Code, CI/CD, secrets, image GHCR | Gratuite | 2 et 5 |
| Supabase | Base PostgreSQL et Storage | Gratuite | 1 |
| Render | Backend | Gratuite | 3 |
| Cloudflare | Front et relais `/api` (Pages) | Gratuite | 4 |
| Resend + un domaine à vous | Envoi des e-mails (codes 2FA) | Resend gratuit ; domaine **payant** | 7 |
| UptimeRobot, cron-job.org | Surveillance, réveil de Render et Supabase | Gratuite | 6 |
| Google AI Studio | Clé de la revue IA (facultative) | Gratuite | 5 |

Ensuite, suivez l'**ordre du tout premier déploiement**, en haut de ce fichier. Points propres à un fork :

- **GitHub Actions est désactivé sur un fork** : onglet **Actions → I understand my workflows, go ahead and enable them**.
- **Secrets, variables et règles de protection ne sont pas copiés** : créez ceux de la section 5, puis protégez `main` (**Settings → Rules → Rulesets**) comme décrit dans [CONTRIBUTING.md](../CONTRIBUTING.md#1-circuit-dune-modification).
- **L'image Docker prend le nom de votre compte** (`ghcr.io/<votre compte>/ecampus-backend`) sans rien changer au code : rendez-la publique (section 2) et indiquez-la à Render (section 3).
- **Le domaine `ecampus-news.be` appartient à l'équipe d'origine.** Vérifiez votre propre domaine chez Resend et définissez `RESEND_FROM` sur Render (par exemple `Ecampus <no-reply@votre-domaine>`). Sans cela, la valeur par défaut est refusée par Resend et **toute connexion avec 2FA répond `503`**. Sans domaine du tout, Resend n'envoie qu'à l'adresse de votre propre compte Resend.
- **Adaptez les références à l'équipe d'origine** dans le README : badges et URL du dépôt `Near1807/Ecampus`, adresse de production `ecampus-1hv.pages.dev`, auteurs.

### Changer le mot de passe du superadmin

`ECAMPUS_SUPERADMIN_PASSWORD` ne sert qu'à la création du compte : le changer sur Render ne change pas le compte existant. L'application n'a pas encore d'écran pour changer son mot de passe ; passez par l'API, avec un jeton obtenu en se connectant :

```bash
curl -X PUT https://<projet>.pages.dev/api/users/me/password \
     -H "Authorization: Bearer <accessToken>" -H "Content-Type: application/json" \
     -d '{"currentPassword":"<actuel>","newPassword":"<nouveau, 8 à 72 caractères>"}'
```

### Vérifier le déploiement

1. `GET https://<service>.onrender.com/api/health` répond `200` avec `"database":"UP"`.
2. Une connexion avec 2FA sur le site reçoit bien son code par e-mail.
3. Une petite pull request passe la CI, et son merge déroule le CD jusqu'au déploiement Cloudflare.
4. Les alertes de surveillance arrivent sur votre adresse.
