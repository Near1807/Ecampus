package be.ecampus.ecampusbackend.config;

import java.nio.charset.StandardCharsets;
import java.util.List;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.convert.converter.Converter;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.authentication.AccountStatusUserDetailsChecker;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;

import com.nimbusds.jose.jwk.source.ImmutableSecret;

import be.ecampus.ecampusbackend.security.JwtService;

/**
 * Configuration de sécurité de l'API REST.
 *
 * - API sans état (stateless) : pas de session HTTP, pas de cookie de session.
 * - Authentification par JWT (HS256) dans l'en-tête "Authorization: Bearer ...".
 *   Le jeton est délivré par POST /api/auth/login (voir AuthService et JwtService).
 * - CSRF désactivé : sans danger tant que le jeton passe par l'en-tête Authorization
 *   et jamais par un cookie. À réactiver si le jeton est un jour stocké en cookie.
 * - Une requête non authentifiée sur une route protégée reçoit un 401 (sans redirection).
 * - @EnableMethodSecurity active les @PreAuthorize des contrôleurs.
 */
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    /** HS256 exige une clé d'au moins 256 bits. */
    private static final int MIN_SECRET_BYTES = 32;

    /** Routes accessibles sans authentification. */
    private static final String[] PUBLIC_ROUTES = {
            "/api/health",
            "/error",
            "/api/boost",
            "/api/auth/login",
            "/api/auth/2fa/verify",

            // Documentation OpenAPI (springdoc) et Swagger UI.
            // En production, les désactiver avec les variables d'environnement
            // SPRINGDOC_APIDOCS_ENABLED=false et SPRINGDOC_SWAGGERUI_ENABLED=false.
            "/v3/api-docs/**",
            "/v3/api-docs.yaml",
            "/swagger-ui/**",
            "/swagger-ui.html"
    };

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .oauth2ResourceServer(oauth2 -> oauth2
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(jwtAuthenticationConverter())))
                .sessionManagement(session -> session
                        .sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(PUBLIC_ROUTES).permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/users/register").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/annonces/valide").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/annonces/*/images").permitAll()
                        .anyRequest().authenticated())
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)));

        return http.build();
    }

    /**
     * Transforme un JWT valide (signature et expiration déjà vérifiées par le JwtDecoder)
     * en utilisateur connecté :
     * - refus par défaut : seul un jeton marqué token_use=access est accepté.
     *   Un jeton de challenge 2FA (token_use=mfa) ou tout autre jeton est refusé (401) ;
     * - le claim "roles" (ex. ["ADMIN"]) devient ROLE_ADMIN, pour hasRole(...) ;
     * - le nom de l'utilisateur est le claim "sub" (le mail), comme attendu par UserService.
     *
     * Méthode privée et non @Bean : un bean Converter serait aussi enregistré par Spring MVC
     * comme convertisseur de paramètres, ce qui n'a pas de sens ici.
     */
    private static Converter<Jwt, AbstractAuthenticationToken> jwtAuthenticationConverter() {
        JwtAuthenticationConverter delegate = new JwtAuthenticationConverter();
        delegate.setJwtGrantedAuthoritiesConverter(jwt -> {
            List<String> roles = jwt.getClaimAsStringList(JwtService.CLAIM_ROLES);
            if (roles == null) {
                return List.<GrantedAuthority>of();
            }
            return roles.stream()
                    .map(role -> (GrantedAuthority) new SimpleGrantedAuthority("ROLE_" + role))
                    .toList();
        });

        return jwt -> {
            if (!JwtService.TOKEN_USE_ACCESS.equals(jwt.getClaimAsString(JwtService.CLAIM_TOKEN_USE))) {
                throw new OAuth2AuthenticationException(
                        new OAuth2Error("invalid_token", "Ce jeton ne donne pas accès à l'API", null));
            }
            return delegate.convert(jwt);
        };
    }

    /**
     * Hash des mots de passe. Encodeur "délégant" : bcrypt par défaut, et le préfixe
     * stocké ({bcrypt}...) permet de passer plus tard à Argon2 sans casser les hash existants.
     */
    @Bean
    public PasswordEncoder passwordEncoder() {
        return PasswordEncoderFactories.createDelegatingPasswordEncoder();
    }

    /**
     * Clé secrète de signature des JWT, lue dans ECAMPUS_JWT_SECRET (fichier .env en local).
     * Vérifiée au démarrage : sans elle, l'application refuse de démarrer avec un message clair,
     * au lieu d'échouer au premier login.
     */
    @Bean
    public SecretKey jwtSecretKey(@Value("${ecampus.jwt.secret:}") String secret) {
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < MIN_SECRET_BYTES) {
            throw new IllegalStateException(
                    "ECAMPUS_JWT_SECRET doit être défini et contenir au moins "
                            + MIN_SECRET_BYTES + " octets (par exemple : openssl rand -base64 48).");
        }
        return new SecretKeySpec(bytes, "HmacSHA256");
    }

    @Bean
    public JwtEncoder jwtEncoder(SecretKey jwtSecretKey) {
        return new NimbusJwtEncoder(new ImmutableSecret<>(jwtSecretKey));
    }

    /** Vérifie la signature (HS256 uniquement) et les dates exp / nbf de chaque jeton. */
    @Bean
    public JwtDecoder jwtDecoder(SecretKey jwtSecretKey) {
        return NimbusJwtDecoder.withSecretKey(jwtSecretKey)
                .macAlgorithm(MacAlgorithm.HS256)
                .build();
    }

    /**
     * Vérifie mail + mot de passe au login, avec EcampusUserDetailsService et le PasswordEncoder.
     *
     * L'état du compte (bloqué...) est vérifié APRÈS le mot de passe : ainsi, un compte
     * bloqué n'est révélé (403) qu'à quelqu'un qui connaît déjà le bon mot de passe.
     * Avec un mot de passe faux, la réponse reste un 401, comme pour un mail inconnu.
     */
    @Bean
    public AuthenticationManager authenticationManager(UserDetailsService userDetailsService,
                                                       PasswordEncoder passwordEncoder) {
        DaoAuthenticationProvider provider = new DaoAuthenticationProvider(userDetailsService);
        provider.setPasswordEncoder(passwordEncoder);
        provider.setPreAuthenticationChecks(user -> { });
        provider.setPostAuthenticationChecks(new AccountStatusUserDetailsChecker());
        return new ProviderManager(provider);
    }
}
