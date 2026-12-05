package be.ecampus.ecampusbackend.config;

import be.ecampus.ecampusbackend.service.EmailService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * Envoie un mail de test via Resend au demarrage (profil dev uniquement).
 * Sans RESEND_TEST_TO dans le .env, le test est ignore.
 * Avec l'expediteur onboarding@resend.dev, Resend n'accepte comme destinataire
 * que l'adresse du compte Resend.
 */
@Component
@Profile("dev") // Ne tourne qu'en local
public class MailResendRunner implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(MailResendRunner.class);

    private final EmailService emailService;
    private final String testRecipient;

    public MailResendRunner(EmailService emailService,
                            @Value("${RESEND_TEST_TO:}") String testRecipient) {
        this.emailService = emailService;
        this.testRecipient = testRecipient;
    }

    @Override
    public void run(String... args) {
        if (testRecipient == null || testRecipient.isBlank()) {
            log.info("RESEND_TEST_TO non defini : mail de test Resend ignore");
            return;
        }
        try {
            String id = emailService.sendResend(testRecipient, "Test Resend", "<p>Ça marche !</p>");
            log.info("Mail de test Resend envoye (id={})", id);
        } catch (Exception e) {
            log.warn("Echec de l'envoi du mail de test Resend : {}", e.getMessage());
        }
    }
}
