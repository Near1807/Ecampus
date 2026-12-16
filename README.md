# Ecampus

[![CI](https://img.shields.io/github/actions/workflow/status/Near1807/Ecampus/ci.yaml?style=for-the-badge&label=CI&labelColor=1a1a1a)](https://github.com/Near1807/Ecampus/actions)
[![Java](https://img.shields.io/badge/Java-21-ED8B00.svg?style=for-the-badge&labelColor=1a1a1a&logo=openjdk&logoColor=ED8B00)](https://openjdk.org/)
[![Spring Boot](https://img.shields.io/badge/Spring_Boot-4.1-6DB33F.svg?style=for-the-badge&labelColor=1a1a1a&logo=springboot&logoColor=6DB33F)](https://spring.io/projects/spring-boot)
[![React](https://img.shields.io/badge/React-19-61DAFB.svg?style=for-the-badge&labelColor=1a1a1a&logo=react&logoColor=61DAFB)](https://react.dev/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1.svg?style=for-the-badge&labelColor=1a1a1a&logo=postgresql&logoColor=4169E1)](https://supabase.com/)
[![License](https://img.shields.io/static/v1.svg?style=for-the-badge&label=License&message=AGPL-3.0&colorA=1a1a1a&colorB=D32F2F)](LICENSE.md)

**Ecampus** est le tableau d'affichage numérique de l'ECAM : les étudiants et l'administration y publient des annonces, que des modérateurs valident avant leur mise en ligne, le tout sur un grand tableau en liège intuitif !

Le site web s'appuie sur une API REST Spring Boot et une base PostgreSQL hébergée par Supabase. Chaque annonce s'affiche sur un tableau en liège, sous la forme d'une affiche, d'un post-it, d'un polaroïd ou d'un article de journal. Sa taille sur le tableau dépend de l'importance choisie par le modérateur.

**Fonctionnalités :**

- Tableau public des annonces validées, avec recherche, filtres et fiche détaillée
- Publication d'annonces par catégorie, avec 13 modèles d'affichage, une photo, un lien et une date d'expiration
- Modération : validation avec niveau d'importance, refus, remise en attente, suppression avec justification obligatoire
- Discussions entre un modérateur et l'auteur d'une annonce
- Contact par e-mail de l'auteur d'un objet trouvé ou d'un objet à donner
- Export d'un événement vers un agenda (fichier `.ics`)
- Authentification JWT avec double authentification (code envoyé par e-mail)
- Gestion des comptes : rôles `USER`, `ADMIN`, `SUPERADMIN`, blocage, historique des connexions
- Interface desktop et mobile, mode démo sans backend

---

## Table des matières

- [Objectif](#objectif)
- [Vue d'ensemble](#vue-densemble)
- [Accès à l'application](#accès-à-lapplication)
- [Parcours utilisateur](#parcours-utilisateur)
- [Parcours administrateur](#parcours-administrateur)
- [Données, API et base](#données-api-et-base)
- [Architecture et flux](#architecture-et-flux)
- [Diagrammes UML](#diagrammes-uml)
- [Décisions d'architecture](#décisions-darchitecture)
- [Prérequis](#prérequis)
- [Installation locale](#installation-locale)
- [Lancer le projet](#lancer-le-projet)
- [Tests](#tests)
- [Comptes de test](#comptes-de-test)
- [Organisation du dépôt](#organisation-du-dépôt)
- [Intégration et déploiement continus](#intégration-et-déploiement-continus)
- [Dépannage](#dépannage)
- [Limites connues](#limites-connues)
- [Reprendre le projet](#reprendre-le-projet)
- [Auteurs](#auteurs)

---

## Objectif

Le but principal de ce projet et de remplacer les affiches papier, les mails, et les messages dispersés par un site central : chacun peut publier une annonce, et l'administration garde la main sur ce qui est affiché. Le projet a été réalisé dans le cadre du cours de Software Architecture.

---

## Vue d'ensemble

Le projet est découpé en trois blocs :

| Module | Description |
| ------ | ----------- |
| [`Ecampus-Frontend/`](Ecampus-Frontend) | Application React 19 + Vite + TypeScript + Tailwind CSS 4 |
| [`Ecampus-Backend/`](Ecampus-Backend) | API REST Spring Boot 4.1 (Java 21, Maven) : Spring Security, JWT, Spring Data JPA |
| [`supabase/`](supabase) | Base PostgreSQL 17 : migrations versionnées, données de développement, configuration Supabase locale |

Le navigateur ne contacte jamais le backend directement. Toutes les requêtes `/api/*` passent par le frontend, qui les relaie : Vite en développement, Nginx en Docker, une Cloudflare Pages Function en production. Le frontend utilise donc toujours des URL relatives.

**Documentation détaillée :**

- [Lancer le projet](#lancer-le-projet) (dans ce fichier)
- [Contribuer : circuit d'une modification, règles de `main`, recettes](CONTRIBUTING.md)
- [Backend : commandes et organisation du code](Ecampus-Backend/README.md)
- [Schéma de la base de données](Docs-Ecampus/Base%20de%20donne%CC%81es%20%E2%80%93%20sche%CC%81ma%20v2.md)
- [Tester l'API avec Swagger](Docs-Ecampus/Swagger%20et%20authentification.md)
- [Déploiement en production](Docs-Ecampus/Deploiement.md)
- [Architecture du frontend](Ecampus-Frontend/docs/ARCHITECTURE-FRONTEND.md)
- [Relecture de l'authentification](Ecampus-Backend/Responses.md) (historique, décembre)

---

## Accès à l'application

| Environnement | Adresse |
| ------------- | ------- |
| **Production** | https://ecampus-1hv.pages.dev/ |
| **Docker (local)** | http://localhost:3000 |
| **Développement (local)** | http://localhost:5173 |
| **API (local)** | http://localhost:8080 |
| **Swagger UI (local)** | http://localhost:8080/swagger-ui.html |
| **Supabase Studio (local)** | http://localhost:54323 |
| **Boîte mail de test Mailpit (local)** | http://localhost:54324 |

> [!NOTE]
> En production, le backend tourne sur l'offre gratuite de Render, qui le met en veille après 15 minutes sans requête. Le réveil prend environ 2 minutes ; l'application affiche alors un message d'attente.

---

## Parcours utilisateur

1. **Consulter le tableau sans compte** : annonces validées et non expirées, recherche par mot-clé, filtres par catégorie sur desktop et panneaux par rubrique sur mobile. Un clic ouvre la fiche détaillée ; une annonce qui a une date d'événement peut être ajoutée à son agenda (`.ics`).
2. **Créer un compte** (mot de passe de 8 à 72 caractères), puis **se connecter** avec son e-mail et son mot de passe. Un code à 6 chiffres, valable 5 minutes, est envoyé par e-mail pour terminer la connexion.
3. **Publier une annonce** depuis **Mes annonces** : catégorie, modèle d'affichage, titre, descriptions, date d'événement, date d'expiration (7 jours par défaut, un an au maximum), lien `http(s)` et une photo (JPEG, PNG ou WebP, 10 Mo au maximum). Un aperçu montre l'annonce telle qu'elle apparaîtra sur le tableau.
4. **Suivre ses annonces** : en attente, validée ou refusée. Toute modification, y compris un changement de photo, renvoie l'annonce en modération. L'auteur peut aussi la supprimer.
5. **Répondre à la modération** dans **Discussions**, quand un modérateur demande une modification.
6. **Contacter l'auteur** d'un objet trouvé (« C'est à moi ! ») ou d'un objet à donner (« Ça m'intéresse ! ») : un e-mail pré-rempli s'ouvre dans la messagerie de l'utilisateur.
7. **Se déconnecter** depuis le menu du compte.

---

## Parcours administrateur

Les comptes `ADMIN` et `SUPERADMIN` ont accès à deux pages supplémentaires. Le premier `SUPERADMIN` est créé au démarrage du backend à partir des variables d'environnement, si la base n'en contient encore aucun (voir [Comptes de test](#comptes-de-test)).

1. **Administration** : toutes les annonces, réparties en onglets (en attente, acceptées, refusées, toutes), avec recherche et aperçu de chaque annonce dans son modèle.
2. **Valider** une annonce en lui donnant une importance (standard, important, à la une), qui détermine sa taille sur le tableau, ou la **refuser**. Un administrateur ne modère jamais ses propres annonces.
3. **Demander des modifications** avec le bouton **Message** : une discussion s'ouvre avec l'auteur et se poursuit dans **Discussions**.
4. **Revenir sur une décision** : changer l'importance d'une annonce validée, ou remettre une annonce validée ou refusée en attente.
5. **Supprimer** une annonce depuis sa fiche sur le tableau. Le motif est obligatoire et envoyé à l'auteur dans la messagerie.
6. **Utilisateurs** : recherche, filtre par rôle, promotion d'un `USER` en `ADMIN`, blocage et déblocage des comptes. Seul un `SUPERADMIN` peut rétrograder un `ADMIN` en `USER` ou bloquer un administrateur. Personne ne change son propre rôle ni son propre statut, et le rôle `SUPERADMIN` ne s'attribue pas depuis cette page.

---

## Données, API et base

L'API est exposée sous `/api`. Les routes protégées attendent un jeton d'accès dans l'en-tête `Authorization: Bearer <jeton>`. Les erreurs suivent le format Problem Details (RFC 9457).

**Routes principales :**

| Domaine | Routes | Accès |
| ------- | ------ | ----- |
| Authentification | `POST /api/auth/login`, `POST /api/auth/2fa/verify` | Public |
| Compte | `POST /api/users/register` | Public |
| Compte | `GET /api/users/me`, `PATCH /api/users/me`, `PUT /api/users/me/password`, `GET /api/users/me/connexions` | Connecté |
| Utilisateurs | `GET /api/users`, `POST /api/users`, `GET /api/users/{id}`, `PATCH /api/users/{id}/role`, `PATCH /api/users/{id}/status`, `GET /api/users/{id}/connexions` | Admin (`/{id}` et ses connexions : aussi soi-même) |
| Annonces | `GET /api/annonces/valide`, `GET /api/annonces/{id}/images` | Public |
| Annonces | `GET /api/annonces/me`, `GET /api/annonces/{id}`, `POST /api/annonces`, `PUT /api/annonces/{id}`, `DELETE /api/annonces/{id}`, `GET /api/annonces/{id}/contact` | Connecté (modification et suppression : auteur) |
| Modération | `GET /api/annonces`, `GET /api/annonces/en-attente`, `PATCH /api/annonces/{id}/valider`, `/decliner`, `/priorite`, `/remettre-en-attente`, `POST /api/annonces/{id}/supprimer` | Admin |
| Images | `POST /api/annonces/{id}/images`, `DELETE /api/images/{id}` | Auteur ou admin |
| Messagerie | `POST /api/messagerie/annonces/{id}/ouvrir`, `GET /api/messagerie/users/{userId}/conversations`, `GET` et `POST /api/messagerie/conversations/{id}/messages`, `PATCH /api/messagerie/conversations/{id}/lire` | Participants et admins |
| Divers | `GET /api/templates` (connecté), `GET /api/health` et `GET /api/boost` (public) | |

La liste complète, avec les formats JSON, est disponible dans Swagger UI. Les routes publiques sont déclarées dans [`SecurityConfig.java`](Ecampus-Backend/src/main/java/be/ecampus/ecampusbackend/config/SecurityConfig.java).

**Base de données :** sept tables, créées par les migrations de [`supabase/migrations/`](supabase/migrations).

| Table | Contenu |
| ----- | ------- |
| `users` | Comptes, rôle, statut, 2FA, créateur du compte |
| `annonces` | Contenu, catégorie, modèle, importance, statut de modération, dates, lien |
| `templates` | Les 13 modèles d'affichage (le rendu est du code React, la base garde un code stable) |
| `images` | Chemin des photos dans le bucket Supabase Storage `annonces` |
| `conversations` | Discussion entre un utilisateur et un administrateur |
| `messages` | Messages d'une discussion, avec date de lecture |
| `connexions` | Journal des connexions réussies et échouées |

Plusieurs règles métier sont garanties par des contraintes `CHECK` : un modérateur n'est jamais l'auteur de l'annonce, une annonce en attente n'a pas de modérateur, un lien commence par `http://` ou `https://`, etc. Le fichier [`supabase/seed.sql`](supabase/seed.sql) ajoute 5 comptes et 12 annonces de développement.

---

## Architecture et flux

### Vue d'ensemble (environnement local)

```mermaid
flowchart LR
    U(["Navigateur"]) -->|":3000 Docker / :5173 Vite"| FE["Frontend React<br/>Nginx ou serveur Vite"]
    FE -->|"relais /api/*"| BE["Backend Spring Boot<br/>:8080"]
    BE -->|"JDBC :54322"| DB[("PostgreSQL 17<br/>Supabase local")]
    BE -->|"API REST :54321"| ST[("Supabase Storage<br/>bucket annonces")]
    BE -->|"SMTP :54325"| MP["Mailpit<br/>boîte de test :54324"]
    U -.->|"URL publiques des photos"| ST
```

### Couches du backend

```mermaid
flowchart TB
    REQ["Requête HTTP /api/*"] --> SEC["Spring Security<br/>vérification du JWT HS256, routes publiques"]
    SEC --> C["controller/<br/>routes REST, @PreAuthorize sur le rôle du jeton"]
    C --> S["service/<br/>règles métier, rôle relu en base"]
    S --> R["repository/<br/>Spring Data JPA"]
    R --> DB[("PostgreSQL")]
    S --> EXT["SupabaseStorageService<br/>EmailService : SMTP ou Resend"]
    C -.-> GEH["GlobalExceptionHandler<br/>erreurs au format RFC 9457"]
```

Les contrôleurs échangent des DTO (`dto/`) pour les utilisateurs, l'authentification, les images et les connexions. Les entités (`model/`) reflètent les tables ; le schéma reste défini par les migrations SQL (`ddl-auto: validate`).

### Production

```mermaid
flowchart LR
    U(["Navigateur"]) --> CF["Cloudflare Pages<br/>front statique + Function /api"]
    CF -->|"BACKEND_URL"| RD["Render, offre gratuite<br/>image Docker du backend"]
    RD -->|"session pooler"| SDB[("Supabase cloud<br/>PostgreSQL")]
    RD --> SST[("Supabase Storage")]
    RD -.->|"API HTTPS"| RS["Resend<br/>envoi des e-mails"]
    MON["UptimeRobot / cron-job.org"] -->|"GET /api/health"| RD
```

**Flux principaux :**

- **Authentification** : `POST /api/auth/login` → code 2FA par e-mail → `POST /api/auth/2fa/verify` → jeton d'accès d'une heure, gardé dans le `localStorage` → appels protégés. Après 5 échecs en 15 minutes, le compte est temporairement refusé (`429`).
- **Publication** : création en `EN_ATTENTE` → envoi de la photo → modération → l'annonce validée apparaît dans `GET /api/annonces/valide` jusqu'à sa date d'expiration.
- **Messagerie** : un administrateur ouvre une discussion à propos d'une annonce → l'auteur répond → les messages sont marqués comme lus à l'ouverture.

---

## Diagrammes UML

<details>
<summary><strong>Diagramme de classes : modèle du domaine</strong></summary>

```mermaid
classDiagram
    direction LR
    class User {
        UUID id
        String firstname
        String lastname
        String mail
        String passwordHash
        boolean twoFactorEnabled
        UserStatus status
        UserRole role
        User createdBy
        isAdmin() boolean
        isActive() boolean
    }
    class Annonce {
        UUID id
        UUID auteurId
        UUID moderateurId
        Instant moderatedAt
        Integer templateId
        Categorie categorie
        String titre
        String descriptionCourte
        String descriptionLongue
        NiveauPriorite niveauPriorite
        ValidationStatus validationStatus
        Instant expiresAt
        Instant eventDate
        String lien
        resetModeration()
    }
    class Template {
        Integer id
        String code
        String nom
        boolean actif
    }
    class Image {
        UUID id
        UUID annonceId
        String storagePath
    }
    class Conversation {
        UUID id
        UUID userId
        UUID adminId
    }
    class Message {
        UUID id
        UUID conversationId
        UUID auteurId
        String content
        Instant readAt
    }
    class Connexion {
        UUID id
        UUID userId
        Instant dateHeure
        ConnexionStatus status
    }
    class UserRole {
        <<enumeration>>
        USER
        ADMIN
        SUPERADMIN
    }
    class ValidationStatus {
        <<enumeration>>
        EN_ATTENTE
        VALIDE
        DECLINE
    }
    class NiveauPriorite {
        <<enumeration>>
        STANDARD
        HAUTE_PRIORITE
        A_LA_UNE
    }
    class Categorie {
        <<enumeration>>
        OBJET_TROUVE
        OBJET_A_DONNER
        EVENEMENT
        APPEL_A_PROJET
        PUBLICITE
        ANNONCE_ADMINISTRATION
    }
    User "1" --> "0..*" Annonce : écrit
    User "0..1" --> "0..*" Annonce : modère
    Template "1" --> "0..*" Annonce : met en forme
    Annonce "1" --> "0..*" Image : illustre
    User "1" --> "0..*" Conversation : participe
    Conversation "1" --> "0..*" Message : contient
    User "1" --> "0..*" Message : écrit
    User "1" --> "0..*" Connexion : effectue
    User "0..1" --> "0..*" User : crée
    User ..> UserRole
    Annonce ..> ValidationStatus
    Annonce ..> NiveauPriorite
    Annonce ..> Categorie
```

Les entités référencent les autres tables par leur identifiant (`auteurId`, `annonceId`…) plutôt que par des associations JPA, sauf `User.createdBy`.

</details>

<details>
<summary><strong>Diagramme de classes : module des annonces</strong></summary>

```mermaid
classDiagram
    direction TB
    class AnnonceController {
        getAllValideAnnonces()
        createAnnonce(annonce, auth)
        updateAnnonce(id, annonce, auth)
        validerAnnonce(id, request, auth)
        declinerAnnonce(id, auth)
        supprimerParAdmin(id, request, auth)
    }
    class AnnonceService {
        createAnnonce(request, auth) Annonce
        updateAnnonce(id, request, auth) Annonce
        validerAnnonce(id, priorite, auth) Annonce
        declinerAnnonce(id, auth) Annonce
        remettreEnAttente(id, auth) Annonce
        supprimerParAdmin(id, motif, auth)
        getContactAuteur(id) ContactAuteur
    }
    class UserService {
        currentUser(auth) User
        findUser(id) User
    }
    class TemplateService {
        verifierActif(templateId)
    }
    class ImageService {
        uploadImage(annonceId, file, auth) ImageResponse
        deleteAllByAnnonceId(annonceId)
    }
    class MessagerieService {
        ouvrirConversationPourAnnonce(annonceId, adminId, message) Conversation
    }
    class SupabaseStorageService {
        upload(path, bytes, contentType)
        delete(path)
        getPublicUrl(path) String
    }
    class AnnonceRepository {
        <<interface>>
        findNonExpirees(status, now) List
        findByAuteurId(auteurId) List
        findByValidationStatus(status) List
    }
    AnnonceController --> AnnonceService
    AnnonceController --> UserService
    AnnonceService --> AnnonceRepository
    AnnonceService --> UserService
    AnnonceService --> TemplateService
    AnnonceService --> ImageService
    AnnonceService --> MessagerieService
    ImageService --> SupabaseStorageService
```

</details>

<details>
<summary><strong>Diagramme de séquence : connexion avec double authentification</strong></summary>

```mermaid
sequenceDiagram
    autonumber
    actor U as Utilisateur
    participant F as Frontend
    participant A as AuthService
    participant DB as PostgreSQL
    participant M as EmailService
    U->>F: e-mail et mot de passe
    F->>A: POST /api/auth/login
    A->>DB: compte et échecs des 15 dernières minutes
    alt 5 échecs ou plus
        A-->>F: 429 Trop de tentatives
    else mot de passe faux
        A->>DB: connexion ECHOUEE
        A-->>F: 401
    else compte bloqué
        A->>DB: connexion ECHOUEE
        A-->>F: 403
    else 2FA activée
        A->>M: code à 6 chiffres, valable 5 minutes
        A-->>F: challengeToken, mfaRequired = true
        U->>F: code reçu par e-mail
        F->>A: POST /api/auth/2fa/verify
        A->>DB: connexion REUSSIE
        A-->>F: accessToken (JWT, 1 heure)
    else 2FA désactivée
        A->>DB: connexion REUSSIE
        A-->>F: accessToken (JWT, 1 heure)
    end
    F->>F: jeton gardé dans le localStorage
```

</details>

<details>
<summary><strong>Diagramme de séquence : publication et modération d'une annonce</strong></summary>

```mermaid
sequenceDiagram
    autonumber
    actor Au as Auteur
    actor Ad as Administrateur
    participant API as API Ecampus
    participant DB as PostgreSQL
    participant ST as Supabase Storage
    Au->>API: POST /api/annonces
    API->>DB: annonce EN_ATTENTE, expiration à 7 jours par défaut
    API-->>Au: 201 Created
    Au->>API: POST /api/annonces/{id}/images
    API->>ST: envoi de la photo, l'ancienne est remplacée
    API->>DB: ligne dans images
    Ad->>API: GET /api/annonces
    API-->>Ad: toutes les annonces
    opt modifications demandées
        Ad->>API: POST /api/messagerie/annonces/{id}/ouvrir
        API->>DB: conversation et premier message
        Au->>API: PUT /api/annonces/{id}
        API->>DB: contenu modifié, retour en EN_ATTENTE
    end
    alt validation
        Ad->>API: PATCH /api/annonces/{id}/valider avec niveauPriorite
        API->>DB: VALIDE, moderateur_id, moderated_at
    else refus
        Ad->>API: PATCH /api/annonces/{id}/decliner
        API->>DB: DECLINE, moderateur_id, moderated_at
    end
    API-->>Ad: annonce mise à jour
```

</details>

<details>
<summary><strong>Diagramme d'états : cycle de vie d'une annonce</strong></summary>

```mermaid
stateDiagram-v2
    state "Masquée du tableau (expirée)" as Expiree
    [*] --> EN_ATTENTE : création par l'auteur
    EN_ATTENTE --> VALIDE : validation avec une importance
    EN_ATTENTE --> DECLINE : refus
    VALIDE --> EN_ATTENTE : modification ou nouvelle photo de l'auteur, remise en attente
    DECLINE --> EN_ATTENTE : modification ou nouvelle photo de l'auteur, remise en attente
    VALIDE --> Expiree : date d'expiration dépassée
    EN_ATTENTE --> [*] : suppression
    VALIDE --> [*] : suppression
    DECLINE --> [*] : suppression
    Expiree --> [*]
```

</details>

<details>
<summary><strong>Diagramme d'activités : publier une annonce</strong></summary>

```mermaid
flowchart TD
    A(["Début"]) --> B{"Connecté ?"}
    B -- "non" --> L["Connexion avec code 2FA"] --> C
    B -- "oui" --> C["Remplir le formulaire de Mes annonces"]
    C --> D{"Champs valides ?"}
    D -- "non" --> C
    D -- "oui" --> E["Annonce enregistrée en attente"]
    E --> F{"Photo choisie ?"}
    F -- "oui" --> G["Envoi de la photo"] --> H
    F -- "non" --> H["Examen par un administrateur autre que l'auteur"]
    H --> I{"Décision"}
    I -- "modifications demandées" --> J["Message dans Discussions"] --> C
    I -- "refus" --> K(["Annonce refusée"])
    I -- "validation" --> M["Importance choisie"] --> N["Affichée sur le tableau jusqu'à son expiration"]
    N --> O(["Fin"])
```

</details>

---

## Décisions d'architecture

| Décision | Choix retenu | Justification |
| -------- | ------------ | ------------- |
| Style d'architecture | Client-serveur ; backend en couches `controller` → `service` → `repository` | Responsabilités séparées ; les services se testent sans base grâce à Mockito |
| Base de données | PostgreSQL via Supabase : CLI en local, projet cloud en production | Même moteur partout, Storage intégré pour les photos |
| Schéma | Migrations SQL versionnées, Hibernate en `ddl-auto: validate` | La base est la source de vérité ; une migration appliquée n'est jamais modifiée |
| Règles métier | Contraintes `CHECK`, clés étrangères en `ON DELETE RESTRICT`, index sur les clés étrangères | Les règles tiennent même si le code applicatif a un bug |
| Accès à la base | Row Level Security activée sans politique | L'API REST automatique de Supabase n'expose aucune table ; seul Spring Boot y accède |
| Rôles | Une table `users` avec une colonne `role` | Remplace des tables `ADMINS` et `SUPERADMINS` séparées ; un état incohérent devient impossible |
| Sécurité | API sans état, JWT HS256, 2FA par e-mail, `@PreAuthorize` puis rôle relu en base | Pas de session serveur ; un jeton au rôle périmé ne donne pas plus de droits |
| Communication front-back | URL relatives `/api/*` relayées par Vite, Nginx ou une Cloudflare Function | Même code dans tous les environnements |
| Modèles d'affichage | Un modèle = un composant React ; la base ne garde qu'un code | Ajouter un modèle ne demande aucune logique côté serveur |
| Photos | Fichiers dans Supabase Storage, métadonnées en base, une photo par annonce | La base reste légère ; le backend garde la cohérence entre fichiers et lignes |
| Conteneurisation | Images Docker multi-étapes ; Docker Compose avec un mode développement (`watch`) | Environnement reproductible, images légères exécutées sans root |
| Livraison | GitHub Actions : CI, déploiement enchaîné, revue de code par IA (Gemini), Dependabot | Chaque étape ne démarre que si la précédente a réussi |
| Hébergement | Cloudflare Pages, Render, Supabase et Resend, en offre gratuite | Seul le domaine d'envoi des e-mails (`ecampus-news.be`) est payant |

---

## Prérequis

- [Git](https://git-scm.com/) ; sous Windows, les commandes de ce fichier se tapent dans **Git Bash**, installé avec Git
- [Docker Desktop](https://www.docker.com/products/docker-desktop/), démarré
- [Node.js](https://nodejs.org/) 24 ou plus récent
- Java 21, uniquement pour lancer le backend hors Docker (le wrapper Maven `mvnw` est fourni)

---

## Installation locale

À faire une seule fois, depuis la racine du projet :

```bash
git clone https://github.com/Near1807/Ecampus.git
cd Ecampus
npm install                # installe la CLI Supabase
npx supabase start         # 1re fois : télécharge les images (quelques minutes), applique les migrations et charge seed.sql
npx supabase status        # affiche la clé SERVICE_ROLE_KEY (ou SECRET_KEY) à copier dans .env
cp .env.example .env
cp Ecampus-Frontend/.env.example Ecampus-Frontend/.env.local   # VITE_USE_MOCK=false : le front utilise l'API
```

Renseignez ensuite `.env` (chaque variable est commentée dans [`.env.example`](.env.example)) :

| Variable | En local |
| -------- | -------- |
| `ECAMPUS_JWT_SECRET` | **Obligatoire** : au moins 32 octets, sinon le backend refuse de démarrer. Générer avec `openssl rand -base64 48` (Git Bash) |
| `SUPABASE_SERVICE_KEY` | **Obligatoire pour les photos** : `SERVICE_ROLE_KEY` (`eyJ…`) ou `SECRET_KEY` (`sb_secret_…`) affichée par `npx supabase status` |
| `ECAMPUS_SUPERADMIN_MAIL`, `ECAMPUS_SUPERADMIN_PASSWORD` | Inutiles en local : le compte n'est créé que si la base ne contient **aucun** `SUPERADMIN`, or le seed en crée déjà un (voir [Comptes de test](#comptes-de-test)). Indispensables en production |
| `ReSend_API` | Facultatif : envoi réel des e-mails via Resend ; vide, les e-mails arrivent dans Mailpit |

Sans Git Bash, le secret JWT peut aussi se générer dans PowerShell :

```powershell
$b = New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)
```

Chaque fichier d'exemple existe en deux versions :

| Fichier | Usage |
| ------- | ----- |
| [`.env.example`](.env.example) | Backend en développement : à copier en `.env` |
| [`.env.prod.example`](.env.prod.example) | Backend en production : aide-mémoire des variables à saisir dans Render |
| [`Ecampus-Frontend/.env.example`](Ecampus-Frontend/.env.example) | Frontend en développement : à copier en `.env.local` |
| [`Ecampus-Frontend/.env.prod.example`](Ecampus-Frontend/.env.prod.example) | Frontend en production : variables de Cloudflare Pages |

Les fichiers `.env`, `.env.local` et tous les autres `.env.*` sont ignorés par git : ne les versionnez jamais. Seuls les modèles `*.example` sont versionnés, et ils ne contiennent aucun secret.

---

## Lancer le projet

Supabase doit tourner. Relancez-le après chaque redémarrage du PC, depuis la racine du projet :

```bash
npx supabase start     # PostgreSQL, Studio, Storage, Mailpit
npx supabase db reset  # optionnel : EFFACE la base locale, rejoue les migrations et recharge seed.sql
npx supabase stop      # arrêter Supabase (les données sont gardées)
```

### Option A : avec Docker (recommandé)

```bash
docker compose up -d --build
```

Le fichier `docker-compose.override.yaml` est chargé automatiquement : le frontend tourne avec Vite sur http://localhost:5173. Pour recharger automatiquement le code modifié, lancez la commande sans `-d` et appuyez sur `w` dans le terminal. Pour la version de production servie par Nginx sur http://localhost:3000 :

```bash
docker compose -f docker-compose.yaml up -d --build
```

```bash
docker compose logs -f backend   # logs du backend
docker compose down              # tout arrêter
```

### Option B : sans Docker

Le backend lit le fichier `.env` du dossier depuis lequel il est lancé : copiez-le d'abord dans `Ecampus-Backend/`.

```bash
cp .env Ecampus-Backend/.env
cd Ecampus-Backend
./mvnw spring-boot:run          # PowerShell : .\mvnw.cmd spring-boot:run
```

Dans un second terminal :

```bash
cd Ecampus-Frontend
npm install
npm run dev                     # http://localhost:5173
```

> [!TIP]
> **Premier essai :** ouvrez http://localhost:5173 et connectez-vous avec `admin.seed@ecampus.local` / `EcampusDev2026`. Les pages **Administration** et **Utilisateurs** apparaissent. En local, les codes de double authentification ne partent vers aucune vraie boîte mail : ils arrivent dans Mailpit, sur http://localhost:54324.

---

## Tests

```bash
npx supabase start                  # requis pour les tests de repository
cd Ecampus-Backend
./mvnw test                         # tous les tests
./mvnw test -Dtest='*ServiceTest'   # tests unitaires seulement, sans base
```

| Type | Fichiers | Ce qui est vérifié |
| ---- | -------- | ------------------ |
| Unitaires | `service/*ServiceTest` (Mockito) | Règles métier : modération, rôles, 2FA, e-mails, images, messagerie |
| Persistance | `repository/*RepositoryTest` (`@DataJpaTest`) | Mapping JPA et contraintes SQL sur la base locale, avec rollback après chaque test |
| Sécurité | `controller/AuthSecurityTest` (`@WebMvcTest`) | Routes publiques et protégées, jetons expirés, signature invalide, jeton 2FA refusé |
| Démarrage | `EcampusBackendApplicationTests` | Chargement complet du contexte Spring |
| Données de dev | `config/SeedAccountsTest` | Les comptes de `seed.sql` acceptent le mot de passe documenté (hash `{bcrypt}`) |

Côté frontend, `npm run lint` (Oxlint) et `npm run build` (qui vérifie aussi les types TypeScript) tournent à chaque pull request.

---

## Comptes de test

**En local**, `seed.sql` crée ces comptes au premier `npx supabase start`, puis à chaque `npx supabase db reset`. Leur 2FA est désactivée pour se connecter directement :

| E-mail | Rôle | Mot de passe |
| ------ | ---- | ------------ |
| `maxime.seed@ecampus.local` | `USER` | `EcampusDev2026` |
| `alice.seed@ecampus.local` | `USER` | `EcampusDev2026` |
| `thomas.seed@ecampus.local` | `USER` | `EcampusDev2026` |
| `admin.seed@ecampus.local` | `ADMIN` | `EcampusDev2026` |
| `superadmin.seed@ecampus.local` | `SUPERADMIN` | `EcampusDev2026` |

Le test `SeedAccountsTest` vérifie que ce mot de passe correspond bien aux hashs du seed.

**Pour tester la double authentification en local**, créez un compte depuis la page d'inscription : tout nouveau compte a la 2FA activée, et le code arrive dans Mailpit (http://localhost:54324).

**En production**, `seed.sql` n'est jamais appliqué. Au premier démarrage, la base ne contient aucun `SUPERADMIN` : le backend crée celui défini par `ECAMPUS_SUPERADMIN_MAIL` et `ECAMPUS_SUPERADMIN_PASSWORD` sur Render, avec la 2FA activée (code envoyé à cette adresse). Ce compte promeut ensuite les autres administrateurs depuis la page **Utilisateurs**.

---

## Organisation du dépôt

```
Ecampus/
├── Ecampus-Backend/
│   └── src/main/java/be/ecampus/ecampusbackend/
│       ├── controller/      # Routes REST
│       ├── service/         # Règles métier, e-mails, stockage
│       ├── repository/      # Accès aux données (Spring Data JPA)
│       ├── model/           # Entités JPA
│       ├── dto/             # Objets échangés avec le client
│       ├── security/        # JWT, chargement des comptes
│       ├── config/          # Sécurité, Swagger, création du premier superadmin
│       ├── exception/       # Erreurs métier et format des réponses d'erreur
│       └── common/          # Énumérations (rôles, statuts, catégories…)
├── Ecampus-Frontend/
│   ├── src/
│   │   ├── api/             # Appels à l'API et détection du réveil du serveur
│   │   ├── auth/            # Contexte de connexion, routes protégées
│   │   ├── components/      # Cartes du tableau, fiches, mise en page, composants UI
│   │   ├── layout/          # Placement automatique des annonces sur la grille
│   │   ├── pages/           # Tableau desktop et mobile
│   │   ├── data/            # Données du mode démo
│   │   └── …                # Une page par dossier (Login, Mes-Annonces, Administration…)
│   ├── functions/api/       # Relais /api/* de Cloudflare Pages
│   ├── docs/                # Documentation du frontend
│   ├── .env.example         # Variables du front en développement
│   └── .env.prod.example    # Variables du front en production (Cloudflare Pages)
├── supabase/
│   ├── migrations/          # Schéma versionné
│   ├── scripts/             # Script de nettoyage ponctuel (images en double)
│   └── seed.sql             # Données de développement
├── Docs-Ecampus/            # Documentation du projet
├── .github/                 # CI, CD, revue IA, Dependabot
├── docker-compose.yaml
├── docker-compose.override.yaml
├── CONTRIBUTING.md          # Circuit d'une modification, recettes
├── .env.example             # Variables du backend en développement
└── .env.prod.example        # Variables du backend en production (Render)
```

---

## Intégration et déploiement continus

```mermaid
flowchart LR
    PR["Pull request vers main"] --> CI["CI<br/>tests backend<br/>lint + build frontend<br/>images Docker"]
    PR --> AI["Revue IA par Gemini<br/>commentaire non bloquant"]
    MG["Merge sur main"] --> CI2["CI"] --> MIG["Migrations<br/>Supabase cloud"]
    MIG --> BK["Image GHCR<br/>+ déploiement Render"]
    BK --> HC{"/api/health<br/>renvoie le commit ?"}
    HC -->|"oui"| FR["Build du front<br/>+ Cloudflare Pages"]
```

- La **CI** ne lance que les jobs concernés par les fichiers modifiés. Les tests backend tournent contre une vraie base PostgreSQL 17, sur laquelle les migrations sont appliquées.
- Le **CD** attend, pendant 10 minutes au plus, que `/api/health` renvoie le commit déployé avec la base joignable, avant de publier le frontend.
- La **revue IA** commente chaque pull request (sécurité, requêtes N+1, bugs probables, tests manquants) sans jamais bloquer un merge.
- **Dependabot** propose chaque mois les mises à jour de Maven, npm, Docker et GitHub Actions.

> [!WARNING]
> **Un merge sur `main` met la production à jour**, migrations de base comprises, sans autre validation. La branche `main` est protégée (ruleset *Ci-Cd*) : pull request obligatoire avec **une approbation**, les 4 jobs de la CI au vert, ni push forcé ni suppression. Le circuit complet est décrit dans [CONTRIBUTING.md](CONTRIBUTING.md).

Le détail (services à créer, secrets GitHub, surveillance, déploiement depuis un fork) est dans [Deploiement.md](Docs-Ecampus/Deploiement.md).

---

## Dépannage

| Problème | Solution |
| -------- | -------- |
| Le backend s'arrête au démarrage | `ECAMPUS_JWT_SECRET` est absent ou fait moins de 32 octets ; hors Docker, vérifier que `.env` est bien dans `Ecampus-Backend/` |
| `Connection refused` vers le port 54322 | Supabase n'est pas démarré : `npx supabase start` |
| Le tableau affiche des annonces fictives | `Ecampus-Frontend/.env.local` avec `VITE_USE_MOCK=false` est absent ; avec Docker, reconstruire ensuite les images (`--build`) |
| Code 2FA jamais reçu en local | Le consulter dans Mailpit : http://localhost:54324 |
| Réponse `429` à la connexion | 5 échecs en 15 minutes : attendre la fin de la fenêtre |
| Réponse `401` sur une route | Jeton absent ou expiré : se reconnecter |
| Réponse `403` | Rôle insuffisant ou compte bloqué |
| Envoi de photo en erreur `500` | Renseigner `SUPABASE_SERVICE_KEY` ; ne pas définir `SUPABASE_URL` en local |
| `port is already allocated` (8080) | Un backend tourne déjà : l'arrêter ou lancer `docker compose down` |
| Swagger affiche la page React | Utiliser le port `8080` du backend, pas celui du frontend |

---

## Limites connues

Ce qui n'est pas fait, ou fonctionne avec une contrainte. Ce sont les premières pistes de travail.

| Sujet | État |
| ----- | ---- |
| Mot de passe oublié | La page `/forgotten-password` existe, mais aucune route backend ne la traite (`TODO` dans `Forgotten-Password.tsx`). Un administrateur ne peut pas non plus réinitialiser un mot de passe |
| Catégorie `JOURNAL` | Utilisée par le front (cartes du journal) mais absente de l'énumération Java `Categorie` et de la contrainte SQL : une annonce `JOURNAL` ne peut pas être enregistrée. Voir [ARCHITECTURE-FRONTEND.md §16](Ecampus-Frontend/docs/ARCHITECTURE-FRONTEND.md#16-limites-connues-et-à-faire) |
| Codes 2FA | Gardés en mémoire du backend : perdus à chaque redémarrage (il suffit de se reconnecter), et incompatibles avec plusieurs instances du backend. La colonne `users.two_factor_secret` n'est pas utilisée |
| Hébergement gratuit | Render se met en veille après 15 minutes (réveil d'environ 2 minutes) ; Resend envoie 100 e-mails par jour au plus ; Supabase met en pause un projet inactif, ce qu'évite le ping de surveillance |
| Domaine d'envoi des e-mails | Payant, à renouveler chaque année (`ecampus-news.be` pour la production actuelle). S'il expire, plus aucun code 2FA ne part et toute connexion avec 2FA échoue (`503`) |
| Tests du frontend | Aucun test automatisé : la CI vérifie seulement le lint et le build |

---

## Reprendre le projet

**Pour développer :**

1. Suivre [Installation locale](#installation-locale) puis [Lancer le projet](#lancer-le-projet), et se connecter avec `admin.seed@ecampus.local` / `EcampusDev2026`.
2. Lire [CONTRIBUTING.md](CONTRIBUTING.md) : circuit d'une modification jusqu'à la production, règles de `main`, recettes (nouvelle migration, nouvelle route, nouvelle variable d'environnement).
3. Explorer l'API dans Swagger UI : pas à pas dans [Swagger et authentification](Docs-Ecampus/Swagger%20et%20authentification.md).
4. Lire [ARCHITECTURE-FRONTEND.md](Ecampus-Frontend/docs/ARCHITECTURE-FRONTEND.md) pour les pages, les cartes et le placement sur la grille.
5. Avant de toucher au modèle de données, lire le [schéma de la base](Docs-Ecampus/Base%20de%20donne%CC%81es%20%E2%80%93%20sche%CC%81ma%20v2.md) et les migrations de [`supabase/migrations/`](supabase/migrations).
6. Choisir un premier sujet dans les [Limites connues](#limites-connues).

**Pour déployer sa propre production :** forker le dépôt et créer ses propres comptes (GitHub, Supabase, Render, Cloudflare, Resend avec son propre domaine), en suivant [Deploiement.md, section 8](Docs-Ecampus/Deploiement.md#8-reprendre-le-projet-sur-ses-propres-comptes). Aucun compte ni secret de l'équipe d'origine n'est nécessaire.

---

## Auteurs

| Nom | Rôle |
| --- | ---- |
| CHOUAA Mohamed | Backend |
| JOLY Maxime | Backend |
| KENFACK FOKOUA Steve | Backend |
| LEMAN Thomas | Base de données & Frontend |
| LOYIM TCHIOFOUO Mike Branly | Frontend |
| NOAH AWONO Charles | CI/CD |
