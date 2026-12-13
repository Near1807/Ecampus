package be.ecampus.ecampusbackend.config;


import be.ecampus.ecampusbackend.service.EmailService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("dev") // Ne tourne qu'en local
public class MailTestRunner implements CommandLineRunner {
    private static final Logger log = LoggerFactory.getLogger(MailTestRunner.class); // recupere les logs | creer des logs pour cette class
    private EmailService emailService ;

    public MailTestRunner (EmailService emailService) {
        this.emailService = emailService;
    }

    @Override
    public void run(String... args) {
        // Avec Resend, le mail partirait vraiment vers une adresse inexistante : on l'ignore.
        if (emailService.isResendEnabled()) {
            log.info("Resend actif : mail de test SMTP ignore");
            return;
        }
        try {
            emailService.sendEmail("moi@test.be", "Test", "Ça marche !");
            log.info("Mail de test envoyé");
        } catch (Exception e) {
            log.warn("Echec de l'envoi du mail de test : {}", e.getMessage());
        }
    }
}
