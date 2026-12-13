package be.ecampus.ecampusbackend.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import javax.crypto.spec.SecretKeySpec;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;

import com.nimbusds.jose.jwk.source.ImmutableSecret;

import be.ecampus.ecampusbackend.common.UserRole;
import be.ecampus.ecampusbackend.config.SecurityConfig;
import be.ecampus.ecampusbackend.dto.AuthDtos.LoginResponse;
import be.ecampus.ecampusbackend.dto.AuthDtos.VerifyRequest;
import be.ecampus.ecampusbackend.dto.UserDtos.PageResponse;
import be.ecampus.ecampusbackend.dto.UserDtos.UserResponse;
import be.ecampus.ecampusbackend.exception.ApiException;
import be.ecampus.ecampusbackend.model.User;
import be.ecampus.ecampusbackend.security.JwtService;
import be.ecampus.ecampusbackend.service.AuthService;
import be.ecampus.ecampusbackend.service.MessagerieService;
import be.ecampus.ecampusbackend.service.AnnonceService;
import be.ecampus.ecampusbackend.service.UserService;

/**
 * Sécurité HTTP de l'étape 1, avec la vraie SecurityConfig et de vrais jetons signés.
 * Les jetons sont envoyés dans l'en-tête Authorization (et non avec le helper jwt() de
 * spring-security-test, qui contournerait le décodeur et le convertisseur testés ici).
 */
@WebMvcTest({UserController.class, AuthController.class, MessagerieController.class, AnnonceController.class})
@Import({SecurityConfig.class, JwtService.class})
@TestPropertySource(properties = "ecampus.jwt.secret=" + AuthSecurityTest.SECRET)
class AuthSecurityTest {

    static final String SECRET = "secret-de-test-de-plus-de-32-octets-pour-hs256";
    private static final String MAIL = "ada@ecam.be";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private JwtEncoder jwtEncoder;

    @MockitoBean
    private UserService userService;

    @MockitoBean
    private AuthService authService;

    @MockitoBean
    private MessagerieService messagerieService;

    @MockitoBean
    private AnnonceService annonceService;

    @MockitoBean
    private UserDetailsService userDetailsService;

    private static User user(UserRole role) {
        User user = new User("Ada", "Lovelace", MAIL, "hash");
        user.setRole(role);
        ReflectionTestUtils.setField(user, "id", UUID.randomUUID());
        return user;
    }

    private static String bearer(String token) {
        return "Bearer " + token;
    }

    /** Jeton signé par la vraie clé, avec des dates et un token_use choisis. */
    private String signedToken(Instant issuedAt, Instant expiresAt, String tokenUse) {
        JwtClaimsSet.Builder claims = JwtClaimsSet.builder()
                .subject(MAIL)
                .issuedAt(issuedAt)
                .expiresAt(expiresAt)
                .claim(JwtService.CLAIM_ROLES, List.of("USER"));
        if (tokenUse != null) {
            claims.claim(JwtService.CLAIM_TOKEN_USE, tokenUse);
        }
        return jwtEncoder.encode(JwtEncoderParameters.from(
                JwsHeader.with(MacAlgorithm.HS256).build(), claims.build())).getTokenValue();
    }

    // ------------------------------------------------------------------ routes protégées

    @Test
    void protectedRouteWithoutTokenGives401() throws Exception {
        mockMvc.perform(get("/api/users/me"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void protectedRouteWithAValidAccessTokenIsAllowedAndSeesTheMail() throws Exception {
        User user = user(UserRole.USER);
        when(userService.getMe(any())).thenReturn(UserResponse.from(user));

        mockMvc.perform(get("/api/users/me")
                        .header(HttpHeaders.AUTHORIZATION, bearer(jwtService.createAccessToken(user))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mail").value(MAIL));

        verify(userService).getMe(argThat(auth -> MAIL.equals(auth.getName())));
    }

    @Test
    void protectedRouteWithAChallengeTokenGives401() throws Exception {
        String challenge = jwtService.createChallengeToken(user(UserRole.USER));

        mockMvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, bearer(challenge)))
                .andExpect(status().isUnauthorized());

        verify(userService, never()).getMe(any());
    }

    @Test
    void tokenWithoutTokenUseGives401() throws Exception {
        String token = signedToken(Instant.now(), Instant.now().plusSeconds(600), null);

        mockMvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, bearer(token)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void expiredTokenGives401() throws Exception {
        // Expiré depuis 1 h : bien au-delà de la tolérance d'horloge (60 s) du décodeur.
        String token = signedToken(Instant.now().minusSeconds(7200), Instant.now().minusSeconds(3600),
                JwtService.TOKEN_USE_ACCESS);

        mockMvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, bearer(token)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void tokenSignedWithAnotherKeyGives401() throws Exception {
        JwtEncoder otherEncoder = new NimbusJwtEncoder(new ImmutableSecret<>(new SecretKeySpec(
                "une-autre-cle-secrete-de-plus-de-32-octets".getBytes(StandardCharsets.UTF_8), "HmacSHA256")));
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .subject(MAIL)
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(600))
                .claim(JwtService.CLAIM_TOKEN_USE, JwtService.TOKEN_USE_ACCESS)
                .claim(JwtService.CLAIM_ROLES, List.of("SUPERADMIN"))
                .build();
        String forged = otherEncoder.encode(JwtEncoderParameters.from(
                JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();

        mockMvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, bearer(forged)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void rolesClaimBecomesSpringRoles() throws Exception {
        when(userService.search(any(), any(), any(), any(), any()))
                .thenReturn(new PageResponse<UserResponse>(List.of(), 0, 20, 0, 0));

        mockMvc.perform(get("/api/users")
                        .header(HttpHeaders.AUTHORIZATION, bearer(jwtService.createAccessToken(user(UserRole.USER)))))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/users")
                        .header(HttpHeaders.AUTHORIZATION, bearer(jwtService.createAccessToken(user(UserRole.ADMIN)))))
                .andExpect(status().isOk());
    }

    @Test
    void messagerieIsNoLongerPublic() throws Exception {
        mockMvc.perform(get("/api/messagerie/users/" + UUID.randomUUID() + "/conversations"))
                .andExpect(status().isUnauthorized());
    }

    // ------------------------------------------------------------------ /api/auth

    @Test
    void loginIsPublicAndReturnsTheToken() throws Exception {
        when(authService.login(any())).thenReturn(LoginResponse.authenticated("access-token"));

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mail\":\"ada@ecam.be\",\"password\":\"motdepasse\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").value("access-token"))
                .andExpect(jsonPath("$.mfaRequired").value(false));
    }

    @Test
    void loginWithAWrongPasswordGives401() throws Exception {
        when(authService.login(any()))
                .thenThrow(new ApiException(HttpStatus.UNAUTHORIZED, "Adresse e-mail ou mot de passe incorrect"));

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mail\":\"ada@ecam.be\",\"password\":\"faux\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void loginWithABlockedAccountGives403() throws Exception {
        when(authService.login(any())).thenThrow(ApiException.forbidden("Compte bloqué"));

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mail\":\"ada@ecam.be\",\"password\":\"motdepasse\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void loginWithAnInvalidMailGives400() throws Exception {
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mail\":\"pas-un-mail\",\"password\":\"motdepasse\"}"))
                .andExpect(status().isBadRequest());

        verify(authService, never()).login(any());
    }

    @Test
    void verifyIsPublic() throws Exception {
        when(authService.verify(any())).thenReturn(LoginResponse.authenticated("access-token"));

        mockMvc.perform(post("/api/auth/2fa/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"challengeToken\":\"abc\",\"code\":\"123456\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").value("access-token"));

        verify(authService).verify(eq(new VerifyRequest("abc", "123456")));
    }

    // ------------------------------------------------------------------ annonces

    @Test
    void regularUserCannotListAllAnnonces() throws Exception {
        mockMvc.perform(get("/api/annonces")
                        .header(HttpHeaders.AUTHORIZATION, bearer(jwtService.createAccessToken(user(UserRole.USER)))))
                .andExpect(status().isForbidden());

        verify(annonceService, never()).getAllAnnonces();
    }

    @Test
    void adminCanListAllAnnonces() throws Exception {
        when(annonceService.getAllAnnonces()).thenReturn(List.of());

        mockMvc.perform(get("/api/annonces")
                        .header(HttpHeaders.AUTHORIZATION, bearer(jwtService.createAccessToken(user(UserRole.ADMIN)))))
                .andExpect(status().isOk());
    }
}
