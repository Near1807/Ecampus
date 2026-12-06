package be.ecampus.ecampusbackend.service;

import java.time.Duration;
import java.util.Optional;

import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.LockedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.stereotype.Service;

import be.ecampus.ecampusbackend.common.ConnexionStatus;
import be.ecampus.ecampusbackend.dto.AuthDtos.LoginRequest;
import be.ecampus.ecampusbackend.dto.AuthDtos.LoginResponse;
import be.ecampus.ecampusbackend.dto.AuthDtos.VerifyRequest;
import be.ecampus.ecampusbackend.exception.ApiException;
import be.ecampus.ecampusbackend.model.User;
import be.ecampus.ecampusbackend.repository.UserRepository;
import be.ecampus.ecampusbackend.security.JwtService;

/**
 * Login et vérification 2FA.
 *
 * | Cas                                   | Réponse                     | Journal (connexions) |
 * |---------------------------------------|-----------------------------|----------------------|
 * | mail inconnu ou mot de passe faux     | 401                         | ECHOUEE si le compte existe |
 * | bon mot de passe, compte bloqué       | 403                         | ECHOUEE              |
 * | trop d'échecs récents                 | 429                         | (rien)               |
 * | bon mot de passe, sans 2FA            | 200 + jeton d'accès         | REUSSIE              |
 * | bon mot de passe, 2FA requise         | 200 + jeton de challenge    | (rien, on attend le code) |
 * | code 2FA faux                         | 401                         | ECHOUEE              |
 * | code 2FA bon                          | 200 + jeton d'accès         | REUSSIE              |
 *
 * Pas de @Transactional ici : chaque ligne du journal est écrite dans sa propre transaction
 * par ConnexionService, pour qu'un échec (exception) ne l'annule pas.
 */
@Service
public class AuthService {

    /** Au-delà de MAX_FAILURES échecs pendant FAILURE_WINDOW, le compte est temporairement refusé. */
    static final int MAX_FAILURES = 5;
    static final Duration FAILURE_WINDOW = Duration.ofMinutes(15);
    private final AuthenticationManager authenticationManager;
    private final UserRepository userRepository;
    private final ConnexionService connexionService;
    private final TwoFactorService twoFactorService;
    private final JwtService jwtService;

    public AuthService(AuthenticationManager authenticationManager,
                       UserRepository userRepository,
                       ConnexionService connexionService,
                       TwoFactorService twoFactorService,
                       JwtService jwtService) {
        this.authenticationManager = authenticationManager;
        this.userRepository = userRepository;
        this.connexionService = connexionService;
        this.twoFactorService = twoFactorService;
        this.jwtService = jwtService;
    }

    public LoginResponse login(LoginRequest request) {
        String mail = UserService.normalizeMail(request.mail());
        Optional<User> found = userRepository.findByMailIgnoreCase(mail);
        found.ifPresent(this::refuseIfTooManyFailures);

        try {
            authenticationManager.authenticate(
                    UsernamePasswordAuthenticationToken.unauthenticated(mail, request.password()));
        } catch (LockedException e) {
            found.ifPresent(user -> connexionService.enregistrer(user.getId(), ConnexionStatus.ECHOUEE));
            throw ApiException.forbidden("Compte bloqué");
        } catch (AuthenticationException e) {
            found.ifPresent(user -> connexionService.enregistrer(user.getId(), ConnexionStatus.ECHOUEE));
            throw invalidCredentials();
        }

        // Le mot de passe est correct, donc le compte existe.
        User user = found.orElseThrow(AuthService::invalidCredentials);

        if (twoFactorService.isRequired(user)) {
            twoFactorService.sendCode(user);
            return LoginResponse.challenge(jwtService.createChallengeToken(user));
        }
        connexionService.enregistrer(user.getId(), ConnexionStatus.REUSSIE);
        return LoginResponse.authenticated(jwtService.createAccessToken(user));
    }

    public LoginResponse verify(VerifyRequest request) {
        String mail;
        try {
            mail = jwtService.validateChallengeToken(request.challengeToken());
        } catch (JwtException e) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Jeton de vérification invalide ou expiré");
        }

        User user = userRepository.findByMailIgnoreCase(mail)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Jeton de vérification invalide ou expiré"));
        if (!user.isActive()) {
            throw ApiException.forbidden("Compte bloqué");
        }
        refuseIfTooManyFailures(user);

        if (!twoFactorService.verifyCode(user, request.code())) {
            connexionService.enregistrer(user.getId(), ConnexionStatus.ECHOUEE);
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Code de vérification incorrect");
        }
        connexionService.enregistrer(user.getId(), ConnexionStatus.REUSSIE);
        return LoginResponse.authenticated(jwtService.createAccessToken(user));
    }

    private void refuseIfTooManyFailures(User user) {
        if (connexionService.nombreEchecsRecents(user.getId(), FAILURE_WINDOW) >= MAX_FAILURES) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
                    "Trop de tentatives échouées. Réessayez dans " + FAILURE_WINDOW.toMinutes() + " minutes.");
        }
    }

    private static ApiException invalidCredentials() {
        return new ApiException(HttpStatus.UNAUTHORIZED, "Adresse e-mail ou mot de passe incorrect");
    }
}
