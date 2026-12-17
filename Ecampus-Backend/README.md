# Ecampus : backend

API REST Spring Boot 4.1 (Java 21, Maven) : Spring Security avec JWT, Spring Data JPA sur PostgreSQL (Supabase), e-mails par SMTP (Mailpit en local) ou par l'API Resend.

## Commandes

Supabase local doit tourner (`npx supabase start` à la racine du projet). Le backend lit le `.env` du dossier courant : copiez celui de la racine ici (`cp ../.env .env`).

```bash
./mvnw spring-boot:run                 # http://localhost:8080 (PowerShell : .\mvnw.cmd spring-boot:run)
./mvnw test                            # tous les tests (base locale requise)
./mvnw test -Dtest='*ServiceTest'      # tests unitaires seulement, sans base
./mvnw -DskipTests package             # construit target/*.jar
```

Swagger UI : http://localhost:8080/swagger-ui.html (connexion pas à pas : [Swagger et authentification](../Docs-Ecampus/Swagger%20et%20authentification.md)).

En profil `dev` (par défaut), deux mails de test partent au démarrage : un via SMTP, visible dans Mailpit (http://localhost:54324), et un via Resend si `RESEND_TEST_TO` est défini. C'est normal.

## Organisation du code

Package `be.ecampus.ecampusbackend`, en couches : `controller` → `service` → `repository`.

| Dossier | Contenu |
| --- | --- |
| `controller/` | Routes REST : annonces, authentification, utilisateurs, images, messagerie, connexions, modèles, santé. Les droits par rôle sont posés avec `@PreAuthorize` |
| `service/` | Règles métier ; `TwoFactorService` (codes 2FA en mémoire), `EmailService` (SMTP ou Resend), `SupabaseStorageService` (photos) |
| `repository/` | Interfaces Spring Data JPA |
| `model/` | Entités JPA, miroir des tables. Le schéma vient des migrations (`ddl-auto: validate`) |
| `dto/` | Objets échangés avec le client, avec leurs règles de validation |
| `security/` | `JwtService` (jetons d'accès et de challenge 2FA), `EcampusUserDetailsService` |
| `config/` | `SecurityConfig` (routes publiques, JWT, encodeur de mots de passe), `OpenApigConfig` (Swagger), `SuperAdminBootstrap` (premier superadmin), envois de test en profil `dev` |
| `exception/` | `ApiException` et `GlobalExceptionHandler` : erreurs au format RFC 9457 |
| `common/` | Énumérations : rôles, statuts, catégories, priorités |

Configuration : [`src/main/resources/application.yaml`](src/main/resources/application.yaml). Les valeurs viennent des variables d'environnement, décrites dans [`.env.example`](../.env.example) (développement) et [`.env.prod.example`](../.env.prod.example) (production). Modèles d'e-mail : `src/main/resources/templates/mail/` (`forgotten-password.html` est prêt mais pas encore utilisé).

## Pour aller plus loin

- Vue d'ensemble, routes, diagrammes UML, tests : [README principal](../README.md)
- Ajouter une route, une migration, une variable : [CONTRIBUTING.md](../CONTRIBUTING.md)
- Déploiement sur Render : [Deploiement.md](../Docs-Ecampus/Deploiement.md)
- [Responses.md](Responses.md) : relecture de l'authentification du 04/12/2026, **historique** (antérieure au JWT et à la 2FA)
