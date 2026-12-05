package be.ecampus.ecampusbackend.security;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.stereotype.Service;

import be.ecampus.ecampusbackend.model.User;

/**
 * Création et lecture des JWT (HS256). Seule classe qui fabrique des jetons.
 *
 * Deux sortes de jetons, distinguées par le claim token_use :
 * - "access" : jeton d'accès à l'API (sub = mail, roles = [rôle]), durée ecampus.jwt.access-ttl ;
 * - "mfa"    : jeton de challenge 2FA (sub = mail, sans rôle), durée ecampus.jwt.challenge-ttl.
 *              Il ne sert qu'à POST /api/auth/2fa/verify : SecurityConfig le refuse partout ailleurs.
 */
@Service
public class JwtService {

    public static final String CLAIM_TOKEN_USE = "token_use";
    public static final String CLAIM_ROLES = "roles";
    public static final String TOKEN_USE_ACCESS = "access";
    public static final String TOKEN_USE_MFA = "mfa";

    private final JwtEncoder encoder;
    private final JwtDecoder decoder;
    private final Duration accessTtl;
    private final Duration challengeTtl;

    public JwtService(JwtEncoder encoder,
                      JwtDecoder decoder,
                      @Value("${ecampus.jwt.access-ttl:1h}") Duration accessTtl,
                      @Value("${ecampus.jwt.challenge-ttl:5m}") Duration challengeTtl) {
        this.encoder = encoder;
        this.decoder = decoder;
        this.accessTtl = accessTtl;
        this.challengeTtl = challengeTtl;
    }

    /** Jeton d'accès à l'API. */
    public String createAccessToken(User user) {
        Instant now = Instant.now();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .subject(user.getMail())
                .issuedAt(now)
                .expiresAt(now.plus(accessTtl))
                .claim(CLAIM_TOKEN_USE, TOKEN_USE_ACCESS)
                .claim(CLAIM_ROLES, List.of(user.getRole().name()))
                .build();
        return encode(claims);
    }

    /** Jeton de challenge 2FA : court, sans rôle, inutilisable sur les routes de l'API. */
    public String createChallengeToken(User user) {
        Instant now = Instant.now();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .subject(user.getMail())
                .issuedAt(now)
                .expiresAt(now.plus(challengeTtl))
                .claim(CLAIM_TOKEN_USE, TOKEN_USE_MFA)
                .build();
        return encode(claims);
    }

    /**
     * Vérifie un jeton de challenge (signature, expiration, type) et renvoie son sujet (le mail).
     *
     * @throws JwtException si le jeton est invalide, expiré ou n'est pas un jeton de challenge
     */
    public String validateChallengeToken(String token) {
        Jwt jwt = decoder.decode(token);
        if (!TOKEN_USE_MFA.equals(jwt.getClaimAsString(CLAIM_TOKEN_USE))) {
            throw new BadJwtException("Ce n'est pas un jeton de challenge");
        }
        return jwt.getSubject();
    }

    private String encode(JwtClaimsSet claims) {
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        return encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    }
}
