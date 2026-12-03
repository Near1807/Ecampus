# Tester l'API avec Swagger

Ce guide explique comment explorer et tester l'API du backend avec Swagger UI, pourquoi les routes protégées répondent `401` pour l'instant, et comment les tester malgré tout.

## 1. Qu'est-ce que Swagger ?

La dépendance `springdoc-openapi-starter-webmvc-ui` (dans `Ecampus-Backend/pom.xml`) lit les contrôleurs Spring au démarrage et en tire :

- une **description OpenAPI** de l'API : toutes les routes, leurs paramètres et le format JSON attendu ;
- **Swagger UI**, une page web qui affiche cette description et permet d'appeler chaque route depuis le navigateur.

Rien n'est à écrire à la main. Quand une route est ajoutée dans un contrôleur, elle apparaît dans Swagger au prochain redémarrage du backend.

## 2. Ouvrir Swagger

Lancez le backend (voir `Lancement.md`), avec Docker ou en mode développement, puis ouvrez :

| Accès | URL |
| --- | --- |
| Swagger UI | http://localhost:8080/swagger-ui.html |
| Description OpenAPI (JSON) | http://localhost:8080/v3/api-docs |
| Description OpenAPI (YAML) | http://localhost:8080/v3/api-docs.yaml |

> Utilisez le port **8080** (le backend), pas 3000 (le frontend). Nginx et Vite ne transmettent au backend que les adresses qui commencent par `/api`. Sur `localhost:3000/swagger-ui/...`, vous obtenez la page de l'application React, pas Swagger.

Ces adresses sont publiques : elles figurent dans `PUBLIC_ROUTES` de `config/SecurityConfig.java`. Sans cela, Spring Security les bloquerait comme toutes les autres routes.

## 3. Utiliser Swagger

1. Les routes sont regroupées par contrôleur : `user-controller`, `annonce-controller`...
2. Cliquez sur une route, puis sur **Try it out**.
3. Remplissez les paramètres et, si besoin, le corps JSON. Swagger propose un exemple construit à partir du DTO ; la section **Schemas**, en bas de page, décrit chaque objet.
4. Cliquez sur **Execute**.

Swagger affiche alors le code HTTP, le corps de la réponse, et la **commande `curl`** équivalente, pratique pour rejouer la requête dans un terminal.

Exemple avec une route publique, `POST /api/users/register` :

```json
{
  "firstname": "Ada",
  "lastname": "Lovelace",
  "mail": "ada@example.com",
  "password": "motdepasse123"
}
```

Réponse attendue : `201 Created`, avec l'utilisateur créé (`role: USER`, `status: ACTIF`).

> Après une modification du code avec la version Docker, il faut reconstruire l'image (`docker compose up -d --build`) pour que Swagger affiche les nouvelles routes.

## 4. Le problème : les routes protégées répondent 401

### Pourquoi

Swagger n'est qu'un client, comme le navigateur ou le frontend : il envoie la requête telle quelle. Pour accéder à une route protégée, la requête doit prouver **qui l'envoie**. Or, dans `SecurityConfig.java`, le formulaire de login, HTTP Basic et les sessions sont désactivés, et aucun mécanisme de jeton (JWT) n'est encore branché.

Aujourd'hui, une requête n'a donc **aucun moyen** d'indiquer son identité au backend. Toute route protégée répond `401`, quoi qu'on fasse dans Swagger. Ce n'est pas un problème de Swagger.

### Ce qu'on peut tester tout de suite

Seules les routes publiques fonctionnent dans Swagger :

| Route | Rôle |
| --- | --- |
| `GET /api/health` | vérifie que l'API répond |
| `GET /api/boost` | route de test, renvoie `{"status": "BOOST UP"}` |
| `POST /api/users/register` | inscription |
| `GET /api/annonces/valide` | annonces validées |
| `/api/messagerie/**` | toutes les routes de messagerie |

### Lire les codes d'erreur

| Code | Signification |
| --- | --- |
| `401 Unauthorized` | Le backend ne sait pas **qui** vous êtes : aucune identité envoyée, mot de passe faux, ou compte introuvable en base. |
| `403 Forbidden` | Le backend sait qui vous êtes, mais vous n'avez **pas le droit** : rôle insuffisant (`@PreAuthorize`) ou compte bloqué. |

### Comment le backend reconnaît l'utilisateur

Quel que soit le mécanisme choisi, le principe reste le même. `UserService.currentUser(...)` récupère le **mail** de l'utilisateur authentifié (`authentication.getName()`) et le cherche dans la table `users`. Le rôle stocké en base fait foi.

Conséquence : pour tester une route protégée, il faut toujours un **compte qui existe en base** avec ce mail.

## 5. Tester les routes protégées

| Option | État | Usage |
| --- | --- | --- |
| A. Tests automatisés avec un utilisateur simulé | utilisable **aujourd'hui** | vérifier les règles d'accès, à chaque PR dans la CI |
| B. HTTP Basic en local | une dizaine de lignes à ajouter | tester à la main dans Swagger ou avec `curl`, en attendant JWT |
| C. JWT | à implémenter, choix à faire | solution finale, utilisée par le frontend |

### A. Tests automatisés avec un utilisateur simulé

`spring-security-test` est déjà dans le `pom.xml`. Il permet de placer directement un utilisateur « connecté » dans le contexte de sécurité, sans passer par aucun login. Ces tests fonctionnent donc dès maintenant, et ils resteront valables quand JWT sera branché.

Fichier `Ecampus-Backend/src/test/java/be/ecampus/ecampusbackend/controller/UserControllerSecurityTest.java` :

```java
package be.ecampus.ecampusbackend.controller;

import be.ecampus.ecampusbackend.model.User;
import be.ecampus.ecampusbackend.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc   // fournit MockMvc : des requêtes HTTP simulées, sans vrai serveur
@Transactional          // annule les insertions en base à la fin de chaque test
class UserControllerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Test
    void meWithoutAuthenticationReturns401() throws Exception {
        mockMvc.perform(get("/api/users/me"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void meReturnsTheConnectedUser() throws Exception {
        // Le compte doit exister : le service le cherche en base par son mail.
        userRepository.saveAndFlush(new User("Ada", "Lovelace", "ada@example.com", "hash"));

        mockMvc.perform(get("/api/users/me")
                        .with(user("ada@example.com").roles("USER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mail").value("ada@example.com"));
    }

    @Test
    @WithMockUser(username = "ada@example.com", roles = "USER")
    void aUserCannotListAccounts() throws Exception {
        // Refusé par @PreAuthorize("hasAnyRole('ADMIN', 'SUPERADMIN')")
        mockMvc.perform(get("/api/users"))
                .andExpect(status().isForbidden());
    }
}
```

Deux façons de simuler l'utilisateur :

- `.with(user("mail").roles("ROLE"))` sur une requête précise ;
- `@WithMockUser(username = "mail", roles = "ROLE")` sur toute la méthode de test.

Lancer ce test (Supabase démarré, depuis `Ecampus-Backend`) :

```bash
./mvnw test -Dtest=UserControllerSecurityTest
```

> Spring Boot 4 a déplacé certaines annotations de test. `AutoConfigureMockMvc` se trouve dans `org.springframework.boot.webmvc.test.autoconfigure`, et non plus dans `org.springframework.boot.test.autoconfigure.web.servlet` comme dans les tutoriels pour Spring Boot 3.

### B. HTTP Basic en local

Avec HTTP Basic, le client envoie son mail et son mot de passe dans l'en-tête `Authorization` de **chaque** requête. Spring les vérifie avec `EcampusUserDetailsService` et le `PasswordEncoder` (bcrypt), qui existent déjà. Il n'y a ni jeton ni route de login.

C'est la façon la plus rapide de tester à la main, mais elle ne doit **jamais** être activée en production. Ces modifications ne sont pas encore dans le code.

**1. Rendre HTTP Basic activable par une variable**, désactivé par défaut. Dans `application.yml`, sous le bloc `ecampus:` existant :

```yaml
ecampus:
  security:
    http-basic: ${ECAMPUS_HTTP_BASIC:false}
```

Dans `SecurityConfig.java`, remplacez `.httpBasic(AbstractHttpConfigurer::disable)` par :

```java
.httpBasic(basic -> {
    if (!httpBasicEnabled) {
        basic.disable();
    }
})
```

et ajoutez ce champ dans la classe :

```java
@Value("${ecampus.security.http-basic:false}")
private boolean httpBasicEnabled;
```

**2. Ajouter le bouton « Authorize » dans Swagger.** Créez `config/OpenApiConfig.java` :

```java
package be.ecampus.ecampusbackend.config;

import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.enums.SecuritySchemeType;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.security.SecurityScheme;
import org.springframework.context.annotation.Configuration;

@Configuration
@OpenAPIDefinition(security = @SecurityRequirement(name = "basicAuth"))
@SecurityScheme(name = "basicAuth", type = SecuritySchemeType.HTTP, scheme = "basic")
class OpenApiConfig {
}
```

**3. Utilisation.** Lancez le backend en mode développement avec la variable :

```bash
cd Ecampus-Backend
$env:ECAMPUS_HTTP_BASIC="true"   # Windows (PowerShell)
./mvnw spring-boot:run
```

Dans Swagger :

1. Créez un compte avec `POST /api/users/register`, ou utilisez un compte existant.
2. Cliquez sur **Authorize** (le cadenas), saisissez le mail et le mot de passe, puis validez.
3. Toutes les requêtes suivantes envoient ces identifiants : `GET /api/users/me` répond `200`.

En ligne de commande :

```bash
curl -u ada@example.com:motdepasse123 http://localhost:8080/api/users/me
```

**Tester les routes ADMIN et SUPERADMIN.** `/api/users/register` crée toujours un `USER`. Pour obtenir un SUPERADMIN, définissez ces variables avant de lancer le backend :

```bash
$env:ECAMPUS_SUPERADMIN_MAIL="admin@example.com"
$env:ECAMPUS_SUPERADMIN_PASSWORD="motdepasse123"   # entre 8 et 72 caractères
```

Le compte n'est créé au démarrage que s'il n'existe encore **aucun** SUPERADMIN en base. Ce SUPERADMIN peut ensuite créer des ADMIN (`POST /api/users`) ou changer un rôle (`PATCH /api/users/{id}/role`).

> `docker-compose.yaml` ne transmet pas encore ces variables au conteneur du backend. Utilisez le mode développement pour cette option.

### C. JWT (solution cible)

**Principe :**

1. Le client envoie **une seule fois** son mail et son mot de passe à une route de login, par exemple `POST /api/auth/login`.
2. Le backend les vérifie et renvoie un **jeton signé** (JWT). Ce jeton contient le mail de l'utilisateur et une date d'expiration.
3. Le client joint ce jeton à chaque requête : `Authorization: Bearer <jeton>`. Le backend vérifie la signature et l'expiration, sans session côté serveur. Cela correspond à la configuration `STATELESS` actuelle.

**Choix à faire en équipe :** qui délivre le jeton ? (voir le commentaire en tête de `SecurityConfig.java`)

| Option | Qui délivre le jeton | Conséquences |
| --- | --- | --- |
| Login Spring | le backend, via une route `/api/auth/login` | L'inscription, la table `users` et les hash bcrypt sont déjà gérés par Spring. Il reste à ajouter `spring-boot-starter-oauth2-resource-server`, une clé secrète et le contrôleur de login. |
| Supabase Auth | Supabase (service Auth, déjà lancé en local) | Les comptes vivraient dans la table `auth.users` de Supabase, et non dans votre table `users`. Il faudrait synchroniser les deux, et les mots de passe ne seraient plus gérés par Spring. |

Quel que soit le choix, le jeton doit permettre à Spring de retrouver le **mail** de l'utilisateur (`authentication.getName()`), car `UserService.currentUser(...)` cherche le compte par mail. Avec un JWT, c'est en général la claim `sub`.

**Dans Swagger**, une fois JWT en place, déclarez un schéma « bearer » à la place du schéma « basic » de l'option B :

```java
@SecurityScheme(name = "bearerAuth", type = SecuritySchemeType.HTTP,
                scheme = "bearer", bearerFormat = "JWT")
```

Ensuite :

1. Appelez la route de login dans Swagger et copiez le jeton reçu.
2. Cliquez sur **Authorize** et collez le jeton seul : Swagger ajoute lui-même `Bearer `.

Avec `curl` :

```bash
curl -H "Authorization: Bearer <jeton>" http://localhost:8080/api/users/me
```

Les tests de l'option A n'auront pas à changer : l'utilisateur simulé contourne le mécanisme d'authentification, quel qu'il soit.

## 6. En production

La documentation de l'API liste toutes les routes et leurs paramètres, ce qui aide aussi un attaquant. Désactivez-la avec ces variables d'environnement :

```env
SPRINGDOC_APIDOCS_ENABLED=false
SPRINGDOC_SWAGGERUI_ENABLED=false
```

Les adresses de Swagger répondent alors `404`. HTTP Basic (option B) reste désactivé tant que `ECAMPUS_HTTP_BASIC` n'est pas défini.

## 7. Problèmes fréquents

| Symptôme | Cause / solution |
| --- | --- |
| La page de l'application React s'affiche à la place de Swagger | Vous êtes sur le port 3000. Utilisez http://localhost:8080/swagger-ui.html. |
| `Failed to load API definition` | Swagger n'arrive pas à lire `/v3/api-docs`. Vérifiez que `/v3/api-docs/**` est dans `PUBLIC_ROUTES` et regardez les logs du backend. |
| `401` sur une route protégée | Normal sans mécanisme d'authentification (voir partie 4). Avec HTTP Basic : mail ou mot de passe incorrect. |
| `401` « Utilisateur inconnu » dans un test avec utilisateur simulé | Le mail simulé n'existe pas en base. Créez le compte dans le test. |
| `403` | Rôle insuffisant pour la route, ou compte bloqué. |
| Une nouvelle route n'apparaît pas | Redémarrez le backend. En Docker : `docker compose up -d --build`. |
