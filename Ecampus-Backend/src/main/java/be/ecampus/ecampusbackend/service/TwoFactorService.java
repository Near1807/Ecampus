package be.ecampus.ecampusbackend.service;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.mail.MailException;
import org.springframework.stereotype.Service;

import be.ecampus.ecampusbackend.exception.ApiException;
import be.ecampus.ecampusbackend.model.User;

/**
 * Seconde vérification (2FA) au login, par code envoyé par mail.
 *
 * - La 2FA est requise si users.two_factor_enabled vaut true.
 * - Au login, un code à 6 chiffres est généré (SecureRandom), gardé CODE_TTL, puis envoyé par mail.
 * - Le code ne sert qu'une fois ; un nouveau login remplace le code précédent.
 * - Le nombre d'essais est limité par AuthService (journal des connexions ECHOUEE).
 *
 * Limite : les codes sont gardés en mémoire. Ils sont perdus au redémarrage et ne sont pas
 * partagés entre plusieurs instances du serveur. Pour plusieurs instances, les stocker en base.
 */
@Service
public class TwoFactorService {

    static final Duration CODE_TTL = Duration.ofMinutes(5);
    private static final String TEMPLATE_PATH = "templates/mail/two-factor-code.html";

    private final EmailService emailService;
    private final SecureRandom random = new SecureRandom();
    private final Map<UUID, PendingCode> codes = new ConcurrentHashMap<>();

    private record PendingCode(String code, Instant expiresAt) {
    }

    // Modele HTML du mail, charge une seule fois au demarrage ({{code}} et {{minutes}} sont remplaces).
    private final String htmlTemplate;

    public TwoFactorService(EmailService emailService) {
        this.emailService = emailService;
        this.htmlTemplate = loadTemplate();
    }

    private static String loadTemplate() {
        try (InputStream in = new ClassPathResource(TEMPLATE_PATH).getInputStream()) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException("Modele de mail introuvable : " + TEMPLATE_PATH, e);
        }
    }

    String renderHtml(String code) {
        return htmlTemplate
                .replace("{{code}}", code)
                .replace("{{minutes}}", String.valueOf(CODE_TTL.toMinutes()));
    }

    private static String renderText(String code) {
        return "Votre code de connexion : " + code + "\n\n"
                + "Il expire dans " + CODE_TTL.toMinutes() + " minutes.\n"
                + "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.";
    }

    /** Une seconde vérification est-elle requise pour cet utilisateur ? */
    public boolean isRequired(User user) {
        return user.isTwoFactorEnabled();
    }

    /** Génère un nouveau code, le garde CODE_TTL et l'envoie par mail à l'utilisateur. */
    public void sendCode(User user) {
        String code = String.format("%06d", random.nextInt(1_000_000));
        codes.put(user.getId(), new PendingCode(code, Instant.now().plus(CODE_TTL)));
        try {
            emailService.sendHtmlEmail(user.getMail(), "Votre code de connexion eCampus",
                    renderHtml(code), renderText(code));
        } catch (MailException e) {
            codes.remove(user.getId());
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Impossible d'envoyer le code de vérification. Réessayez plus tard.");
        }
    }

    /** Vérifie le code saisi : bon code, non expiré, utilisable une seule fois. */
    public boolean verifyCode(User user, String code) {
        PendingCode pending = codes.get(user.getId());
        if (pending == null || code == null) {
            return false;
        }
        if (Instant.now().isAfter(pending.expiresAt())) {
            codes.remove(user.getId(), pending);
            return false;
        }
        boolean ok = MessageDigest.isEqual(
                pending.code().getBytes(StandardCharsets.UTF_8),
                code.trim().getBytes(StandardCharsets.UTF_8));
        if (ok) {
            codes.remove(user.getId(), pending);
        }
        return ok;
    }
}
