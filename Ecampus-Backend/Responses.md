# Authentification Ecampus : relecture, fonctionnement et plan 2FA

> [!NOTE]
> **Document historique.** Cette relecture décrit l'état du code au 04/12/2026. Depuis, ce qu'elle
> signalait comme manquant a été fait : connexion par JWT (`POST /api/auth/login`), double
> authentification par e-mail (`POST /api/auth/2fa/verify`), activée par défaut pour les nouveaux
> comptes, et limitation à 5 échecs en 15 minutes. Les e-mails partent par Resend en production.
> Pour le fonctionnement actuel, voir le [README](../README.md) et
> [Swagger et authentification](../Docs-Ecampus/Swagger%20et%20authentification.md).

> Relecture du back-end (`Ecampus-Backend`) au 04/12/2026, commit `dcee0de`.
> J'ai aussi regardé la page `Login.tsx` du front et la migration SQL Supabase.

---

## 1. Résumé (TL;DR)

- **Ce qui est fait et propre :** l'inscription, le hash des mots de passe (bcrypt),
  le pont `UserDetailsService`, les rôles USER / ADMIN / SUPERADMIN, le blocage de
  compte, la création du premier superadmin et l'envoi de mail.
- **Ce qui manque, et c'est bloquant :** **il n'existe pas encore de route de connexion.**
  Aucun mécanisme ne transforme « mail + mot de passe » en preuve d'identité
  (ni JWT, ni HTTP Basic, ni session). Toutes les routes en `.authenticated()`
  répondent donc **toujours 401**. Le front le confirme : `Login.tsx` affiche
  toujours l'erreur, et `config/devUser.ts` code en dur un id utilisateur.
- **Ma recommandation :**
  1. Brancher d'abord un **login par JWT** (prérequis à toute 2FA).
  2. Ajouter ensuite une **2FA par code envoyé par mail**. C'est le plus simple, car
     l'infrastructure mail existe déjà (`EmailService` et la boîte de test Supabase
     sur le port 54325).
  3. En option, ajouter une **2FA TOTP par QR code** (Google Authenticator, etc.).
     La colonne `two_factor_secret` existe déjà pour ça.

---

## 2. Comment fonctionne ton code aujourd'hui

### 2.1 Les pièces

| Fichier | Rôle |
|---|---|
| `config/SecurityConfig.java` | Chaîne de filtres Spring Security : API **stateless**, CSRF / formLogin / httpBasic / logout **désactivés**, routes publiques, 401 sans redirection, `@EnableMethodSecurity` pour les `@PreAuthorize`. Déclare le `PasswordEncoder` (délégant, bcrypt par défaut, préfixe `{bcrypt}`). |
| `security/EcampusUserDetailsService.java` | Traduit une ligne `users` en `UserDetails` : username = mail, autorité `ROLE_<role>`, `accountLocked` si le statut vaut `BLOQUE`. |
| `controller/UserController.java` | Routes `/api/users` : register (public), `me`, changement de mot de passe, administration. |
| `service/UserService.java` | Règles métier. `currentUser(auth)` relit l'utilisateur **en base** à partir de `authentication.getName()` (le mail) et refuse un compte bloqué. |
| `dto/UserDtos.java` | Records validés (mot de passe de 8 à 72 caractères, 72 étant la limite de bcrypt). `UserResponse` n'expose jamais le hash ni le secret 2FA. |
| `model/User.java` | Entité `users`, avec déjà `twoFactorEnabled` et `twoFactorSecret`. |
| `model/Connexion.java` et `ConnexionRepository` | Journal des connexions (`REUSSIE` / `ECHOUEE` / `DECONNECTE`). **Jamais utilisé pour l'instant.** |
| `config/SuperAdminBootstrap.java` | Crée le premier SUPERADMIN au démarrage (hash fait côté Java). |
| `service/EmailService.java` | Envoi de mail texte via `JavaMailSender`. En dev, il passe par le SMTP de test Supabase (`localhost:54325`), consultable dans l'interface Inbucket/Mailpit. |

### 2.2 Le parcours d'une requête

```
Inscription :  POST /api/users/register  (public)
   -> UserService.register -> newUser()
        - mail normalisé en minuscules, unicité vérifiée (409 sinon)
        - passwordEncoder.encode(password)  =>  "{bcrypt}$2a$10$..."
        - rôle USER, statut ACTIF, 2FA désactivée
   -> 201 + UserResponse

Requête protégée :  GET /api/users/me
   -> SecurityFilterChain : aucun filtre ne sait lire une identité
   -> l'utilisateur reste anonyme -> HttpStatusEntryPoint -> 401   <-- état actuel
```

Ce qui est bien pensé :
- le **rôle est relu en base** à chaque requête (`currentUser`). Un jeton contenant
  un rôle périmé ne donne donc pas plus de droits ;
- l'encodeur délégant permettra de passer à Argon2 plus tard sans casser les hash existants ;
- `UsernameNotFoundException("Identifiants invalides")` ne révèle pas si le mail existe.

Ce qu'il manque : le maillon entre « mail + mot de passe » et `Authentication`.
`EcampusUserDetailsService` et `PasswordEncoder` sont prêts, mais **rien ne les appelle**.

### 2.3 Autres points relevés pendant la relecture

| # | Point | Gravité | Suggestion |
|---|---|---|---|
| 1 | Pas de route `/api/auth/login`, donc toute l'API protégée est inaccessible | Bloquant | Voir l'étape 1 du plan |
| 2 | `/api/messagerie/**` est en `permitAll`. N'importe qui peut lire les conversations de n'importe quel `userId` | Élevée | La protéger dès que le JWT est en place, et utiliser l'utilisateur du jeton plutôt qu'un `userId` passé dans l'URL |
| 3 | `application.yaml` contient un mail et le mot de passe `steve123` par défaut pour le superadmin, et ce fichier est commité | Élevée | Retirer les valeurs par défaut (`${ECAMPUS_SUPERADMIN_PASSWORD:}`) et les mettre dans `.env` |
| 4 | Les enums sont dans le dossier `common/` mais déclarent `package ...model;` | Faible (ça compile, mais c'est trompeur) | Aligner le dossier et le package |
| 5 | `Role` et `UserRole` sont deux enums identiques | Faible | N'en garder qu'un |
| 6 | `MailTestRunner` envoie un mail à chaque démarrage en dev | Faible | Le supprimer une fois le mail validé, ou le mettre derrière un profil dédié |
| 7 | La dépendance `twilio` n'est pas utilisée | Faible | La retirer (ou la garder pour une 2FA par SMS, que je ne recommande pas, voir 3.4) |
| 8 | La table `connexions` n'est jamais remplie | Moyenne | L'alimenter dans le login (succès et échec), elle servira aussi à limiter les tentatives |

---

## 3. Les options de 2FA

### 3.1 Option A : code à 6 chiffres envoyé par mail (recommandée en premier)

**Principe :** après un mot de passe correct, le serveur génère un code aléatoire,
l'envoie par mail et attend ce code avant de délivrer le vrai jeton.

- ✅ Très simple pour l'utilisateur, aucune application à installer.
- ✅ Tu as déjà `EmailService` et une boîte de test locale.
- ✅ Cohérent avec « accès réservé à la communauté @ecam.be » : on prouve en plus
  qu'on possède la boîte mail.
- ⚠️ La sécurité dépend de celle de la boîte mail, et les mails peuvent arriver avec du retard.
- ⚠️ Il faut une nouvelle table pour stocker les codes (hashés, avec expiration et nombre d'essais).

### 3.2 Option B : TOTP via QR code (Google Authenticator, Microsoft Authenticator, Aegis…)

**Principe :** à l'activation, le serveur génère un secret et l'affiche sous forme de
QR code (`otpauth://totp/Ecampus:mail?secret=...&issuer=Ecampus`). L'application
du téléphone calcule ensuite un code à 6 chiffres toutes les 30 s (RFC 6238).
Le serveur recalcule le même code et compare.

- ✅ Standard, plus sûr que le mail, fonctionne hors ligne, aucun envoi.
- ✅ La colonne `users.two_factor_secret` existe déjà.
- ⚠️ Il faut un écran d'activation (QR code, puis confirmation par un premier code).
- ⚠️ Il faut des **codes de secours** au cas où l'utilisateur perd son téléphone.
- ⚠️ Le secret doit être **chiffré** en base (AES-GCM avec une clé fournie par variable d'environnement).

### 3.3 Option C : QR code de connexion (style WhatsApp Web)

Le site affiche un QR code, et un téléphone déjà connecté le scanne pour valider la session.
C'est élégant, mais il faut une application mobile connectée, ou du polling ou du WebSocket.
**C'est trop lourd pour ce projet.** Je ne le recommande pas.

### 3.4 Pourquoi pas le SMS (Twilio) ?

Il est payant, il faut stocker les numéros de téléphone (RGPD) et il est vulnérable
au SIM-swapping. Le mail ou le TOTP couvrent mieux le besoin.

### 3.5 Recommandation

Proposer **le mail par défaut** et **le TOTP en option** que l'utilisateur active
dans son profil. Pour les comptes ADMIN et SUPERADMIN, on peut **imposer** la 2FA.
Le champ `two_factor_enabled` (booléen) devient alors une méthode :
`two_factor_method` = `NONE | EMAIL | TOTP`.

---

## 4. Le flux cible

```
┌────────┐ 1. POST /api/auth/login {mail, password}            ┌─────────┐
│ Front  │ ───────────────────────────────────────────────────▶│ Backend │
│        │                                                     │         │
│        │   a) 2FA désactivée : 200 {accessToken}             │         │
│        │   b) 2FA activée    : 200 {mfaRequired: true,       │         │
│        │                            method: "EMAIL"|"TOTP",  │         │
│        │                            challengeToken}          │  (code envoyé
│        │ ◀───────────────────────────────────────────────────│   par mail si EMAIL)
│        │                                                     │         │
│        │ 2. POST /api/auth/2fa/verify {challengeToken, code} │         │
│        │ ───────────────────────────────────────────────────▶│         │
│        │    200 {accessToken}   ou   401                     │         │
│        │ ◀───────────────────────────────────────────────────│         │
│        │                                                     │         │
│        │ 3. GET /api/... avec Authorization: Bearer <accessToken>      │
└────────┘                                                     └─────────┘
```

- `challengeToken` : JWT **court** (5 min) avec un claim `scope=mfa`. Il **n'ouvre
  aucune autre route**, il sert uniquement à `/2fa/verify`.
- `accessToken` : JWT (par exemple 1 h) avec `sub = mail` et `roles = [...]`.
  Comme `sub = mail`, `authentication.getName()` renvoie le mail, et
  **`UserService.currentUser` fonctionne sans aucune modification**.

---

## 5. Plan d'implémentation

### Étape 1 : login JWT (prérequis)

**Dépendance** (Spring gère la version) :
```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-oauth2-resource-server</artifactId>
</dependency>
```
C'est le support JWT officiel de Spring Security (Nimbus). Pas besoin de `jjwt`.

**Configuration** (`application.yaml`) :
```yaml
ecampus:
  jwt:
    secret: ${ECAMPUS_JWT_SECRET}      # au moins 32 octets aléatoires, dans .env
    access-ttl: 1h
    challenge-ttl: 5m
```

**`SecurityConfig`** :
- ajouter `"/api/auth/login"` et `"/api/auth/2fa/verify"` aux routes publiques ;
- `http.oauth2ResourceServer(o -> o.jwt(j -> j.jwtAuthenticationConverter(converter)))`.
  Le convertisseur lit le claim `roles` et préfixe `ROLE_` pour que `hasRole(...)` fonctionne ;
- créer les beans `JwtEncoder` / `JwtDecoder` (HS256, `NimbusJwtEncoder`, `NimbusJwtDecoder.withSecretKey`) ;
- créer un bean `AuthenticationManager` (un `DaoAuthenticationProvider` avec `EcampusUserDetailsService` et le `PasswordEncoder`) ;
- refuser les jetons `scope=mfa` sur les routes normales (le convertisseur rejette tout jeton qui porte ce scope).

**Nouveaux fichiers :**
- `controller/AuthController.java` : `POST /api/auth/login`, `POST /api/auth/2fa/verify` ;
- `service/AuthService.java` : vérifie le mot de passe, écrit dans `connexions`, décide s'il faut une 2FA ;
- `security/JwtService.java` : `createAccessToken(user)` et `createChallengeToken(user)` ;
- `dto/AuthDtos.java` : `LoginRequest`, `LoginResponse(accessToken, mfaRequired, method, challengeToken)`, `VerifyRequest`.

Squelette de `AuthService.login` :
```java
public LoginResponse login(LoginRequest req) {
    try {
        authManager.authenticate(
            UsernamePasswordAuthenticationToken.unauthenticated(req.mail(), req.password()));
    } catch (LockedException e) {
        throw ApiException.forbidden("Compte bloqué");
    } catch (AuthenticationException e) {
        userRepository.findByMailIgnoreCase(req.mail())
            .ifPresent(u -> connexionRepository.save(new Connexion(u.getId(), ConnexionStatus.ECHOUEE)));
        throw new ApiException(HttpStatus.UNAUTHORIZED, "Identifiants invalides");
    }
    User user = userRepository.findByMailIgnoreCase(req.mail()).orElseThrow();
    return switch (user.getTwoFactorMethod()) {
        case NONE  -> success(user);                       // journal REUSSIE + accessToken
        case EMAIL -> { emailOtpService.sendCode(user);
                        yield LoginResponse.mfa("EMAIL", jwt.createChallengeToken(user)); }
        case TOTP  -> LoginResponse.mfa("TOTP", jwt.createChallengeToken(user));
    };
}
```

**Front :**
- `api/auth.ts` : `login()` et `verify2fa()` ;
- stocker le jeton (en mémoire ou dans `sessionStorage` pour un projet d'école ; un cookie
  `HttpOnly` est plus sûr mais demande de réactiver la protection CSRF) ;
- ajouter le header `Authorization: Bearer` à tous les `fetch` ;
- supprimer `DEV_USER_ID`.

**Tests :** `AuthControllerTest` (MockMvc) : login OK, mauvais mot de passe, compte bloqué, route protégée sans jeton puis avec jeton.

### Étape 2 : 2FA par code mail

**Migration Supabase** (nouveau fichier dans `supabase/migrations/`, nécessaire puisque `ddl-auto: validate`) :
```sql
ALTER TABLE users
    ADD COLUMN two_factor_method VARCHAR(10) NOT NULL DEFAULT 'NONE'
        CHECK (two_factor_method IN ('NONE', 'EMAIL', 'TOTP'));

CREATE TABLE two_factor_codes (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash   VARCHAR(255) NOT NULL,
    expires_at  TIMESTAMPTZ NOT NULL,
    attempts    INT         NOT NULL DEFAULT 0,
    used_at     TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_2fa_codes_user ON two_factor_codes (user_id, created_at DESC);
ALTER TABLE two_factor_codes ENABLE ROW LEVEL SECURITY;
```
(On peut garder `two_factor_enabled` pour la compatibilité, ou le remplacer par `two_factor_method != 'NONE'`.)

**`EmailOtpService`** :
- `sendCode(user)` : invalide les anciens codes, génère `SecureRandom` → `"%06d"`,
  stocke **le hash** (`passwordEncoder.encode(code)`), expiration à 5 min, puis
  `emailService.sendEmail(mail, "Votre code Ecampus", "Code : 123456 (valable 5 minutes)")` ;
- `verify(user, code)` : prend le dernier code non utilisé et non expiré, incrémente
  `attempts` (au-delà de 5, le code est invalidé), compare avec `passwordEncoder.matches`,
  et pose `used_at`.
- Limiter le renvoi : au maximum 1 code toutes les 60 s et 5 codes par heure et par utilisateur.

**Routes en plus :**
- `POST /api/auth/2fa/resend {challengeToken}` ;
- `PUT /api/users/me/2fa {method: "EMAIL" | "NONE", password}` (on redemande le mot de passe pour activer ou désactiver).

**Front :** une page « Entrez le code reçu par mail » (6 cases, bouton « Renvoyer le code »).

**Tester en local :** se connecter, puis ouvrir l'interface mail de Supabase
(`supabase status` donne l'URL d'Inbucket/Mailpit) pour lire le code.

### Étape 3 (optionnelle) : TOTP + QR code

**Dépendance :**
```xml
<dependency>
    <groupId>dev.samstevens.totp</groupId>
    <artifactId>totp</artifactId>
    <version>1.7.1</version>
</dependency>
```
Elle fournit la génération du secret, l'URI `otpauth://`, la génération du QR code
(PNG en data-URI via ZXing) et la vérification avec une tolérance de ±1 période.

**Routes :**
| Méthode | Route | Effet |
|---|---|---|
| POST | `/api/users/me/2fa/totp/setup` | Génère un secret, le stocke **chiffré** en « en attente », renvoie `{qrCodeDataUri, secret}` (le secret sert à la saisie manuelle) |
| POST | `/api/users/me/2fa/totp/enable {code}` | Vérifie un premier code, passe la méthode à `TOTP`, renvoie 10 **codes de secours** (affichés une seule fois, stockés hashés) |
| DELETE | `/api/users/me/2fa/totp {password, code}` | Désactive la 2FA TOTP |

`POST /api/auth/2fa/verify` accepte alors un code TOTP **ou** un code de secours (à usage unique).

**Sécurité :**
- chiffrer `two_factor_secret` avec AES-GCM, clé `ECAMPUS_2FA_KEY` dans `.env` (un petit `AttributeConverter` JPA suffit) ;
- refuser la réutilisation d'un même code TOTP dans sa fenêtre de 30 s (mémoriser le dernier pas de temps utilisé) ;
- une table `two_factor_recovery_codes (user_id, code_hash, used_at)`.

**Front :** dans le profil, un bouton « Activer l'application d'authentification »,
qui affiche `<img src={qrCodeDataUri}>`, un champ pour le premier code, puis la liste des codes de secours.

### Étape 4 : durcissement (transversal)

- **Limiter les tentatives** sur `/login` et `/2fa/verify` : par exemple, bloquer 15 min
  après 5 échecs en comptant les `ECHOUEE` récents dans `connexions` (l'index
  `idx_connexions_user_date` existe déjà, c'est exactement son usage).
- Protéger `/api/messagerie/**` (point 2 du tableau 2.3).
- Retirer les secrets par défaut d'`application.yaml` (point 3).
- Un mail « Nouvelle connexion à votre compte » lors d'un login réussi (optionnel).
- Plus tard : un refresh token (cookie `HttpOnly`) pour ne pas redemander la 2FA toutes les heures.

---

## 6. Ordre de travail conseillé (checklist)

- [x] **1.** Starter `oauth2-resource-server`, `JwtService`, `AuthController /login` (sans 2FA)
- [x] **2.** `SecurityConfig` : resource server + convertisseur de rôles ; tests MockMvc
- [x] **3.** Front : `api/auth.ts`, header `Authorization`, suppression de `DEV_USER_ID`
- [x] **4.** Protéger `/api/messagerie/**` ; nettoyer `application.yaml`
- [ ] **5.** Migration SQL `two_factor_method` + `two_factor_codes`
- [ ] **6.** `EmailOtpService` + `/2fa/verify` + `/2fa/resend` + activation dans le profil
- [ ] **7.** Front : écran de saisie du code
- [x] **8.** Limitation des tentatives via `connexions` (5 échecs en 15 min → 429)
- [ ] **9.** (Option) TOTP : setup / enable / QR code / codes de secours / chiffrement du secret
- [ ] **10.** (Option) 2FA imposée aux ADMIN et SUPERADMIN

Les étapes 1 à 4 rendent l'application réellement utilisable. Les étapes 5 à 8 apportent
la 2FA par mail. L'étape 9 est un bonus de sécurité qu'on peut présenter comme évolution.

---

# Mise à jour : comment fonctionne l'authentification maintenant (étape 1 faite)

> Mise à jour du 04/12/2026, après la correction de l'étape 1 (login JWT).

## 7. Au démarrage du back-end

1. Spring lit `application.yaml`, qui charge aussi le fichier `.env`.
2. `SecurityConfig` lit `ECAMPUS_JWT_SECRET`. S'il manque ou fait moins de 32 octets,
   **l'application refuse de démarrer**, avec un message clair.
3. Avec ce secret, Spring crée :
   - le `JwtEncoder`, qui **signe** les jetons ;
   - le `JwtDecoder`, qui **vérifie** les jetons (HS256 uniquement) ;
   - l'`AuthenticationManager`, qui vérifie mail + mot de passe avec `EcampusUserDetailsService` et bcrypt.
4. `SuperAdminBootstrap` crée le premier superadmin s'il n'existe pas encore, à partir de
   `ECAMPUS_SUPERADMIN_MAIL` et `ECAMPUS_SUPERADMIN_PASSWORD` (dans le `.env`).

## 8. Quand quelqu'un se connecte

```
Navigateur (Login.tsx)                     Back-end
─────────────────────                      ────────
POST /api/auth/login
{ mail, password }  ─────────────────────▶ AuthController → AuthService.login()
                                             1. trop d'échecs récents ?  → 429
                                             2. vérifie le mot de passe (bcrypt)
                                                  faux    → 401 + ligne ECHOUEE
                                                  bloqué  → 403 + ligne ECHOUEE
                                             3. 2FA activée ?
                                                  oui → renvoie un jeton de challenge
                                                  non → ligne REUSSIE + jeton d'accès
                    ◀─────────────────────
{ accessToken: "eyJ...", mfaRequired: false }

api/auth.ts garde le jeton dans sessionStorage,
puis Login.tsx redirige vers "/"
```

Le **jeton d'accès** est un texte signé qui contient :
- `sub` : le mail de l'utilisateur ;
- `roles` : par exemple `["ADMIN"]` ;
- `token_use` : `"access"` ;
- les dates de création et d'expiration (1 h).

Personne ne peut le modifier sans le secret, sinon la signature ne correspond plus.

## 9. Quand le front appelle une route protégée

```
GET /api/messagerie/users/{id}/conversations
Authorization: Bearer eyJ...      ← ajouté automatiquement par authFetch
```

Côté back, dans cet ordre :
1. **`JwtDecoder`** vérifie la signature et l'expiration. Si elles sont mauvaises → **401**.
2. **Le convertisseur** de `SecurityConfig` vérifie que `token_use` vaut `"access"`, sinon → **401**.
   Il transforme ensuite `roles` en `ROLE_ADMIN`, etc.
3. **`@PreAuthorize`** contrôle le rôle. Un rôle insuffisant donne **403**.
4. **Le contrôleur** appelle `userService.currentUser()`. Celui-ci relit l'utilisateur **en base**
   à partir du mail du jeton, et refuse s'il est bloqué.
5. **La messagerie** vérifie aussi que l'utilisateur n'agit qu'en son propre nom, et qu'il
   participe à la conversation (ou qu'il est ADMIN/SUPERADMIN).

Côté front, si le back répond 401 (jeton expiré, par exemple), `authFetch` efface le jeton
et la page renvoie vers `/login`.

## 10. La 2FA (préparée, pas encore active)

Si un compte avait `two_factor_enabled = true` :
1. Le login renverrait un **jeton de challenge** (`token_use = "mfa"`, valable 5 minutes)
   au lieu du jeton d'accès.
2. `Login.tsx` afficherait alors un champ « code ».
3. Le code serait envoyé à `POST /api/auth/2fa/verify`.

Pour l'instant, `TwoFactorService.verifyCode` refuse toujours, car l'envoi du code par mail
est l'étape 2. Aucun compte n'a la 2FA activée, donc personne n'est bloqué. Le jeton de
challenge est refusé partout ailleurs que sur `/2fa/verify`.

## 11. Ce qui est écrit dans la table `connexions`

| Événement | Statut |
|---|---|
| Login réussi, ou code 2FA correct | `REUSSIE` |
| Mauvais mot de passe, compte bloqué ou code faux | `ECHOUEE` |
| Mail inconnu | rien (`user_id` est obligatoire en base) |

Après 5 lignes `ECHOUEE` en 15 minutes, le login de ce compte renvoie **429** jusqu'à la
fin de la fenêtre.

## 12. Fichiers concernés

| Côté | Fichier | Rôle |
|---|---|---|
| Back | `config/SecurityConfig.java` | Routes publiques, resource server JWT, encodeur/décodeur, `AuthenticationManager` |
| Back | `security/JwtService.java` | Seule classe qui crée et lit les jetons |
| Back | `service/AuthService.java` | Login, vérification 2FA, journal, limitation des tentatives |
| Back | `service/TwoFactorService.java` | Décide si la 2FA est requise ; vérification du code (étape 2) |
| Back | `controller/AuthController.java` | `POST /api/auth/login` et `POST /api/auth/2fa/verify` |
| Back | `dto/AuthDtos.java` | `LoginRequest`, `LoginResponse`, `VerifyRequest` |
| Back | `service/ConnexionService.java` | Écriture et lecture du journal `connexions` |
| Front | `api/auth.ts` | `login`, `verify2fa`, `fetchMe`, `authFetch` (en-tête `Authorization`) |
| Front | `Login/Login.tsx` | Formulaire de connexion, puis champ « code » si la 2FA est requise |

## 13. À savoir pour l'équipe

- Chaque membre doit ajouter `ECAMPUS_JWT_SECRET` dans son `.env`
  (par exemple avec `openssl rand -base64 48`), sinon le back ne démarre pas. Pour créer le
  premier superadmin, il faut aussi `ECAMPUS_SUPERADMIN_MAIL` et `ECAMPUS_SUPERADMIN_PASSWORD`.
- La messagerie demande maintenant d'être connecté.
- Tests ajoutés : `AuthServiceTest` (10) et `AuthSecurityTest` (13). Ils couvrent le login
  valide, le mauvais mot de passe (401), le compte bloqué (403), l'absence de jeton (401),
  un jeton valide, un jeton de challenge (refusé), un jeton expiré (refusé) et une signature
  invalide (refusée).
- Pas encore vérifié : le démarrage complet avec la base (Docker n'était pas lancé). Pour le
  faire : `npx supabase start`, puis `./mvnw test` dans `Ecampus-Backend`, puis un login dans
  le navigateur.
