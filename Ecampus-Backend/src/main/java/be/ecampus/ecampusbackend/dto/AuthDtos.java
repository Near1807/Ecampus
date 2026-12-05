package be.ecampus.ecampusbackend.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Objets échangés par l'API /api/auth.
 * Aucune réponse ne contient de mot de passe, de hash ni de secret 2FA : seulement des jetons.
 * Mot de passe : 72 caractères au plus (limite de bcrypt, comme à l'inscription).
 */
public final class AuthDtos {

    private AuthDtos() {
    }

    public record LoginRequest(
            @NotBlank @Email @Size(max = 255) String mail,
            @NotBlank @Size(max = 72) String password) {
    }

    /**
     * Réponse du login et de la vérification 2FA.
     * - Connexion terminée : accessToken rempli, mfaRequired = false.
     * - 2FA requise        : challengeToken rempli, mfaRequired = true ; l'envoyer ensuite
     *                        avec le code à POST /api/auth/2fa/verify.
     */
    public record LoginResponse(
            String accessToken,
            boolean mfaRequired,
            String challengeToken) {

        public static LoginResponse authenticated(String accessToken) {
            return new LoginResponse(accessToken, false, null);
        }

        public static LoginResponse challenge(String challengeToken) {
            return new LoginResponse(null, true, challengeToken);
        }
    }

    public record VerifyRequest(
            @NotBlank String challengeToken,
            @NotBlank @Size(max = 16) String code) {
    }
}
