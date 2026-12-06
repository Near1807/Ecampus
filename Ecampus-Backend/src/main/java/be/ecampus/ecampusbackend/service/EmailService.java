package be.ecampus.ecampusbackend.service;

import com.resend.Resend;
import com.resend.core.exception.ResendException;
import com.resend.services.emails.model.CreateEmailOptions;
import com.resend.services.emails.model.CreateEmailResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);

    private final JavaMailSender mailSender;
    private final String from;

    // Client Resend : null si aucune cle API n'est configuree (ReSend_API absent du .env).
    private final Resend resend;
    // Sans domaine verifie chez Resend, seule l'adresse onboarding@resend.dev est acceptee.
    private final String resendFrom;

    @Autowired
    public EmailService(JavaMailSender mailSender,
                        @Value("${app.mail.from:no-reply@ecampus.local}") String from,
                        @Value("${ReSend_API:}") String resendApiKey,
                        @Value("${app.mail.resend-from:onboarding@resend.dev}") String resendFrom) {
        this(mailSender, from, resendApiKey == null || resendApiKey.isBlank() ? null : new Resend(resendApiKey), resendFrom);
    }

    // Constructeur utilise par les tests pour injecter un client Resend mocke.
    EmailService(JavaMailSender mailSender, String from, Resend resend, String resendFrom) {
        this.mailSender = mailSender;
        this.from = from;
        this.resend = resend;
        this.resendFrom = resendFrom;
    }

    public void sendEmail(String to, String subject, String text) {
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(to);
        message.setSubject(subject);
        message.setText(text);
        mailSender.send(message);
    }

    /**
     * Envoie un mail via l'API Resend.
     *
     * @param to      destinataire
     * @param subject sujet du mail
     * @param html    contenu HTML du mail
     * @return l'identifiant du mail renvoye par Resend
     * @throws IllegalStateException si la cle API Resend n'est pas configuree
     * @throws MailSendException     si Resend refuse l'envoi
     */
    public String sendResend(String to, String subject, String html) {
        if (resend == null) {
            throw new IllegalStateException("Cle API Resend absente : definir ReSend_API dans le .env");
        }

        CreateEmailOptions params = CreateEmailOptions.builder()
                .from(resendFrom)
                .to(to)
                .subject(subject)
                .html(html)
                .build();

        try {
            CreateEmailResponse response = resend.emails().send(params);
            log.info("Mail Resend envoye a {} (id={})", to, response.getId());
            return response.getId();
        } catch (ResendException e) {
            log.error("Echec de l'envoi Resend a {} : {}", to, e.getMessage());
            throw new MailSendException("Echec de l'envoi du mail via Resend", e);
        }
    }
}
