package be.ecampus.ecampusbackend.service;

import com.resend.Resend;
import com.resend.core.exception.ResendException;
import com.resend.services.emails.model.CreateEmailOptions;
import com.resend.services.emails.model.CreateEmailResponse;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailPreparationException;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;

@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);

    private final JavaMailSender mailSender;
    private final String from;

    // Client Resend : null si aucune cle API n'est configuree (ReSend_API absent du .env).
    private final Resend resend;
    // Expediteur Resend : doit appartenir au domaine verifie chez Resend (ecampus-news.be).
    private final String resendFrom;

    @Autowired
    public EmailService(JavaMailSender mailSender,
                        @Value("${app.mail.from:no-reply@ecampus.local}") String from,
                        @Value("${ReSend_API:}") String resendApiKey,
                        @Value("${app.mail.resend-from:Ecampus <no-reply@ecampus-news.be>}") String resendFrom) {
        this(mailSender, from, resendApiKey == null || resendApiKey.isBlank() ? null : new Resend(resendApiKey), resendFrom);
    }

    // Constructeur utilise par les tests pour injecter un client Resend mocke.
    EmailService(JavaMailSender mailSender, String from, Resend resend, String resendFrom) {
        this.mailSender = mailSender;
        this.from = from;
        this.resend = resend;
        this.resendFrom = resendFrom;
    }

    /** Vrai si une cle API Resend est configuree (les mails partent alors pour de vrai). */
    public boolean isResendEnabled() {
        return resend != null;
    }

    /**
     * Envoie un mail texte : via Resend si une cle API est configuree,
     * sinon via SMTP (Mailpit en local).
     */
    public void sendEmail(String to, String subject, String text) {
        if (resend != null) {
            send(CreateEmailOptions.builder()
                    .from(resendFrom)
                    .to(to)
                    .subject(subject)
                    .text(text)
                    .build(), to);
            return;
        }
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(to);
        message.setSubject(subject);
        message.setText(text);
        mailSender.send(message);
    }

    /**
     * Envoie un mail HTML (avec une version texte pour les clients qui n'affichent pas le HTML) :
     * via Resend si une cle API est configuree, sinon via SMTP (Mailpit en local).
     */
    public void sendHtmlEmail(String to, String subject, String html, String text) {
        if (resend != null) {
            send(CreateEmailOptions.builder()
                    .from(resendFrom)
                    .to(to)
                    .subject(subject)
                    .html(html)
                    .text(text)
                    .build(), to);
            return;
        }
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(from);
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(text, html);
            mailSender.send(message);
        } catch (MessagingException e) {
            throw new MailPreparationException("Impossible de preparer le mail HTML", e);
        }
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

        return send(CreateEmailOptions.builder()
                .from(resendFrom)
                .to(to)
                .subject(subject)
                .html(html)
                .build(), to);
    }

    private String send(CreateEmailOptions params, String to) {
        try {
            CreateEmailResponse response = resend.emails().send(params);
            log.info("Mail Resend envoye a {} (id={})", to, response.getId());
            return response.getId();
        } catch (ResendException | RuntimeException e) {
            // RuntimeException : erreurs reseau/timeout du SDK, a traiter comme un echec d'envoi
            log.error("Echec de l'envoi Resend a {} : {}", to, e.getMessage());
            throw new MailSendException("Echec de l'envoi du mail via Resend", e);
        }
    }
}
