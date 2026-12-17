# Tester l'API avec Swagger

Ce guide explique comment explorer l'API du backend avec Swagger UI, et comment s'y connecter pour appeler les routes protégées (jeton JWT, double authentification par e-mail).

## 1. Qu'est-ce que Swagger ?

La dépendance `springdoc-openapi-starter-webmvc-ui` (dans `Ecampus-Backend/pom.xml`) lit les contrôleurs Spring au démarrage et en tire :

- une **description OpenAPI** de l'API : toutes les routes, leurs paramètres et le format JSON attendu ;
- **Swagger UI**, une page web qui affiche cette description et permet d'appeler chaque route depuis le navigateur.

Rien n'est à écrire à la main. Quand une route est ajoutée dans un contrôleur, elle apparaît dans Swagger au prochain redémarrage du backend.

## 2. Ouvrir Swagger

Lancez le projet en local (voir [Lancer le projet](../README.md#lancer-le-projet)), puis ouvrez :

| Accès | URL |
| --- | --- |
| Swagger UI | http://localhost:8080/swagger-ui.html |
| Description OpenAPI (JSON) | http://localhost:8080/v3/api-docs |
| Description OpenAPI (YAML) | http://localhost:8080/v3/api-docs.yaml |

> Utilisez le port **8080** (le backend), pas celui du frontend (5173 avec Vite, 3000 avec Nginx). Vite et Nginx ne transmettent au backend que les adresses qui commencent par `/api` : sur `localhost:5173/swagger-ui/...`, vous obtenez la page de l'application React, pas Swagger.

Swagger n'existe qu'en local : il est désactivé en production (partie 7).

## 3. Utiliser Swagger

1. Les routes sont regroupées par contrôleur : `auth-controller`, `user-controller`, `annonce-controller`...
2. Cliquez sur une route, puis sur **Try it out**.
3. Remplissez les paramètres et, si besoin, le corps JSON. Swagger propose un exemple construit à partir du DTO ; la section **Schemas**, en bas de page, décrit chaque objet.
4. Cliquez sur **Execute**.

Swagger affiche alors le code HTTP, le corps de la réponse, et la **commande `curl`** équivalente, pratique pour rejouer la requête dans un terminal.

> Après une modification du code avec la version Docker, reconstruisez l'image (`docker compose up -d --build`) pour que Swagger affiche les nouvelles routes.

## 4. Se connecter dans Swagger

Les routes protégées attendent un **jeton d'accès** (JWT) dans l'en-tête `Authorization: Bearer <jeton>`. Sans lui, elles répondent `401`. Le jeton s'obtient en deux étapes au plus.

### Quel compte utiliser ?

| Compte | 2FA | Mot de passe | Pour tester |
| --- | --- | --- | --- |
| `maxime.seed@ecampus.local`, `alice.seed@…`, `thomas.seed@…` | non | `EcampusDev2026` | routes `USER` |
| `admin.seed@ecampus.local` | non | `EcampusDev2026` | modération (`ADMIN`) |
| `superadmin.seed@ecampus.local` | non | `EcampusDev2026` | gestion des rôles (`SUPERADMIN`) |
| Compte créé par `POST /api/users/register` | oui | celui choisi | parcours 2FA complet |

Les comptes `*.seed` sont créés par le seed, au premier `npx supabase start` puis à chaque `npx supabase db reset`. Sans 2FA, ils donnent un jeton dès l'étape 1. Le superadmin du `.env` n'existe pas en local : le backend ne le crée que si la base ne contient aucun `SUPERADMIN`, et le seed en fournit déjà un.

### Étape 1 : `POST /api/auth/login`

```json
{
  "mail": "admin.seed@ecampus.local",
  "password": "EcampusDev2026"
}
```

Deux réponses possibles :

| Réponse | Signification | Suite |
| --- | --- | --- |
| `{"accessToken": "eyJ…", "mfaRequired": false, "challengeToken": null}` | Compte sans 2FA : connecté | Étape 3 |
| `{"accessToken": null, "mfaRequired": true, "challengeToken": "eyJ…"}` | Compte avec 2FA : un code à 6 chiffres vient d'être envoyé par e-mail | Étape 2 |

### Étape 2 (comptes avec 2FA) : `POST /api/auth/2fa/verify`

1. Récupérez le code dans **Mailpit**, http://localhost:54324. Si `ReSend_API` est défini dans le `.env`, le code part vers la vraie boîte mail du compte.
2. Envoyez-le avec le `challengeToken` reçu à l'étape 1 :

```json
{
  "challengeToken": "eyJ…",
  "code": "123456"
}
```

La réponse contient l'`accessToken`. Le code et le `challengeToken` expirent après **5 minutes** : passé ce délai, recommencez l'étape 1.

### Étape 3 : bouton **Authorize**

1. Cliquez sur **Authorize** (le cadenas, en haut à droite).
2. Dans `bearerAuth`, collez l'`accessToken` **seul** : Swagger ajoute lui-même `Bearer `.
3. Validez. Toutes les requêtes suivantes envoient le jeton : `GET /api/users/me` répond `200`.

Le jeton reste valable **1 heure**. Grâce à `springdoc.swagger-ui.persist-authorization: true` (dans `application.yaml`), il survit au rechargement de la page. Le schéma `bearerAuth` est déclaré dans `config/OpenApigConfig.java`.

> Le `challengeToken` n'ouvre aucune route protégée : collé dans **Authorize**, il donne `401`. Seul l'`accessToken` fonctionne.

### Avec `curl`

```bash
curl -X POST http://localhost:8080/api/auth/login \
     -H "Content-Type: application/json" \
     -d '{"mail":"admin.seed@ecampus.local","password":"EcampusDev2026"}'

curl -H "Authorization: Bearer <accessToken>" http://localhost:8080/api/users/me
```

## 5. Routes publiques

Ces routes répondent sans jeton. Elles sont déclarées dans `config/SecurityConfig.java` (`PUBLIC_ROUTES` et règles qui suivent) :

| Route | Rôle |
| --- | --- |
| `POST /api/auth/login`, `POST /api/auth/2fa/verify` | connexion |
| `POST /api/users/register` | inscription (crée un `USER`, 2FA activée) |
| `GET /api/annonces/valide` | annonces affichées sur le tableau |
| `GET /api/annonces/{id}/images` | photo d'une annonce |
| `GET /api/health` | état de l'API et de la base, version déployée |
| `GET /api/boost` | route de test, renvoie `{"status": "BOOST UP"}` |
| `/swagger-ui/**`, `/v3/api-docs/**` | Swagger lui-même |

Toutes les autres routes, messagerie comprise, demandent un jeton.

## 6. Lire les codes d'erreur

Les erreurs suivent le format Problem Details (RFC 9457) : le champ `detail` donne la raison.

| Code | Signification |
| --- | --- |
| `400 Bad Request` | Corps invalide : mail mal formé, champ vide, mot de passe de plus de 72 caractères... |
| `401 Unauthorized` | Le backend ne sait pas **qui** vous êtes : jeton absent, expiré ou mal signé, mot de passe faux, code 2FA incorrect ou expiré. |
| `403 Forbidden` | Le backend sait qui vous êtes, mais vous n'avez **pas le droit** : rôle insuffisant (`@PreAuthorize`) ou compte bloqué. |
| `429 Too Many Requests` | 5 échecs de connexion en 15 minutes sur ce compte : attendre la fin de la fenêtre. |
| `503 Service Unavailable` | Le code 2FA n'a pas pu être envoyé : Mailpit arrêté en local, ou clé Resend / domaine d'envoi invalide. |

Le rôle d'un utilisateur est toujours relu en base : un jeton émis avant un changement de rôle ne donne pas plus de droits que le rôle actuel.

## 7. Tests automatisés

`controller/AuthSecurityTest` (`@WebMvcTest`) vérifie les règles d'accès sans base de données ni serveur : routes publiques et protégées, jeton expiré, signature avec une autre clé, `challengeToken` refusé sur une route protégée, rôles. Les services sont simulés avec `@MockitoBean`, et les jetons sont signés avec une clé de test :

```java
mockMvc.perform(get("/api/users/me")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtService.createAccessToken(user)))
        .andExpect(status().isOk());
```

```bash
cd Ecampus-Backend
./mvnw test -Dtest=AuthSecurityTest
```

Pour une nouvelle règle d'accès, ajoutez un test dans cette classe : il tournera à chaque pull request dans la CI.

## 8. En production

La documentation de l'API liste toutes les routes et leurs paramètres, ce qui aide aussi un attaquant. Sur Render, elle est désactivée par ces variables (voir [`.env.prod.example`](../.env.prod.example)) :

```env
SPRINGDOC_APIDOCS_ENABLED=false
SPRINGDOC_SWAGGERUI_ENABLED=false
```

Les adresses de Swagger répondent alors `404`. Pour tester l'API de production, utilisez l'application ou `curl` sur `https://<projet>.pages.dev/api/...` : en production, le code 2FA part par e-mail via Resend.

## 9. Problèmes fréquents

| Symptôme | Cause / solution |
| --- | --- |
| La page de l'application React s'affiche à la place de Swagger | Vous êtes sur le port du frontend. Utilisez http://localhost:8080/swagger-ui.html. |
| `Failed to load API definition` | Swagger n'arrive pas à lire `/v3/api-docs`. Vérifiez que `/v3/api-docs/**` est dans `PUBLIC_ROUTES` et regardez les logs du backend. |
| `401` sur une route protégée après **Authorize** | Jeton expiré (1 heure) ou `challengeToken` collé à la place de l'`accessToken`. Reconnectez-vous. |
| `401` sur `/api/auth/2fa/verify` | Code incorrect, ou plus de 5 minutes depuis le login. Recommencez l'étape 1. |
| `401` au login d'un compte `*.seed` avec `EcampusDev2026` | Base locale créée avant la correction du seed (ancien hash sans préfixe `{bcrypt}`) : `npx supabase db reset`, qui efface les données locales. |
| Aucun code dans Mailpit | Vérifiez que Supabase tourne (`npx supabase status`) et que `ReSend_API` est vide dans le `.env`. |
| `403` | Rôle insuffisant pour la route, ou compte bloqué. |
| Une nouvelle route n'apparaît pas | Redémarrez le backend. En Docker : `docker compose up -d --build`. |
