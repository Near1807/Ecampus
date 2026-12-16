package be.ecampus.ecampusbackend.service;

import com.resend.Resend;
import com.resend.core.exception.ResendException;
import com.resend.services.emails.Emails;
import com.resend.services.emails.model.CreateEmailOptions;
import com.resend.services.emails.model.CreateEmailResponse;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class EmailServiceTest {

    private static final String FROM = "no-reply@ecampus.local";
    private static final String RESEND_FROM = "eCampus <no-reply@ecampus-news.be>";

    @Mock
    private JavaMailSender mailSender;

    @Mock
    private Resend resend;

    @Mock
    private Emails emails;

    private EmailService emailService;   // sans Resend -> SMTP
    private EmailService withResend;     // avec client Resend mocke

    @BeforeEach
    void setUp() {
        // @InjectMocks ne sait pas injecter le String "from", on construit donc le service a la main
        // Sans client Resend : sendEmail passe par SMTP
        emailService = new EmailService(mailSender, FROM, (Resend) null, RESEND_FROM);
        withResend = new EmailService(mailSender, FROM, resend, RESEND_FROM);
    }

    @Test
    void sendEmailUsesResendWhenConfigured() throws ResendException {
        // Arrange
        when(resend.emails()).thenReturn(emails);
        when(emails.send(any(CreateEmailOptions.class))).thenReturn(new CreateEmailResponse("mail-456"));
        ArgumentCaptor<CreateEmailOptions> captor = ArgumentCaptor.forClass(CreateEmailOptions.class);

        // Act
        withResend.sendEmail("etudiant@ecam.be", "Code", "123456");

        // Assert
        verify(emails).send(captor.capture());
        CreateEmailOptions sent = captor.getValue();
        assertEquals(RESEND_FROM, sent.getFrom());
        assertEquals(java.util.List.of("etudiant@ecam.be"), sent.getTo());
        assertEquals("Code", sent.getSubject());
        assertEquals("123456", sent.getText());
        verifyNoInteractions(mailSender);
    }

    @Test
    void sendHtmlEmailUsesResendWithHtmlAndText() throws ResendException {
        // Arrange
        when(resend.emails()).thenReturn(emails);
        when(emails.send(any(CreateEmailOptions.class))).thenReturn(new CreateEmailResponse("mail-789"));
        ArgumentCaptor<CreateEmailOptions> captor = ArgumentCaptor.forClass(CreateEmailOptions.class);

        // Act
        withResend.sendHtmlEmail("etudiant@ecam.be", "Code", "<p>123456</p>", "123456");

        // Assert
        verify(emails).send(captor.capture());
        assertEquals("<p>123456</p>", captor.getValue().getHtml());
        assertEquals("123456", captor.getValue().getText());
        verifyNoInteractions(mailSender);
    }

    @Test
    void sendHtmlEmailFallsBackToSmtp() throws Exception {
        // Arrange : un vrai MimeMessage pour que MimeMessageHelper puisse le remplir
        MimeMessage mime = new MimeMessage((Session) null);
        when(mailSender.createMimeMessage()).thenReturn(mime);

        // Act
        emailService.sendHtmlEmail("etudiant@ecam.be", "Code", "<p>123456</p>", "123456");

        // Assert
        verify(mailSender).send(mime);
        assertEquals(FROM, mime.getFrom()[0].toString());
        assertEquals("etudiant@ecam.be", mime.getAllRecipients()[0].toString());
        assertEquals("Code", mime.getSubject());
    }

    @Test
    void networkErrorFromResendBecomesMailSendException() throws ResendException {
        // Arrange : le SDK peut lever une RuntimeException (timeout, pas de reseau)
        when(resend.emails()).thenReturn(emails);
        when(emails.send(any(CreateEmailOptions.class))).thenThrow(new RuntimeException("timeout"));

        // Act + Assert : TwoFactorService ne rattrape que les MailException
        assertThrows(MailSendException.class,
                () -> withResend.sendHtmlEmail("etudiant@ecam.be", "Code", "<p>x</p>", "x"));
    }

    @Test
    void sendsEmailWithCorrectFields() {
        // Arrange
        ArgumentCaptor<SimpleMailMessage> captor = ArgumentCaptor.forClass(SimpleMailMessage.class);

        // Act
        emailService.sendEmail("etudiant@ecam.be", "Sujet de test", "Contenu du mail");

        // Assert
        verify(mailSender, times(1)).send(captor.capture());
        SimpleMailMessage sent = captor.getValue();

        assertEquals(FROM, sent.getFrom());
        assertArrayEquals(new String[]{"etudiant@ecam.be"}, sent.getTo());
        assertEquals("Sujet de test", sent.getSubject());
        assertEquals("Contenu du mail", sent.getText());
    }

    @Test
    void sendsExactlyOneMessagePerCall() {
        // Act
        emailService.sendEmail("a@ecam.be", "S1", "T1");
        emailService.sendEmail("b@ecam.be", "S2", "T2");

        // Assert
        verify(mailSender, times(2)).send(any(SimpleMailMessage.class));
        verifyNoMoreInteractions(mailSender);
    }

    @Test
    void propagatesExceptionWhenSendingFails() {
        // Arrange
        doThrow(new MailSendException("SMTP indisponible"))
                .when(mailSender).send(any(SimpleMailMessage.class));

        // Act + Assert
        MailSendException ex = assertThrows(MailSendException.class,
                () -> emailService.sendEmail("etudiant@ecam.be", "Sujet", "Texte"));
        assertEquals("SMTP indisponible", ex.getMessage());
    }

    @Test
    void sendResendBuildsOptionsAndReturnsId() throws ResendException {
        // Arrange
        when(resend.emails()).thenReturn(emails);
        when(emails.send(any(CreateEmailOptions.class))).thenReturn(new CreateEmailResponse("mail-123"));
        ArgumentCaptor<CreateEmailOptions> captor = ArgumentCaptor.forClass(CreateEmailOptions.class);

        // Act
        String id = withResend.sendResend("etudiant@ecam.be", "Sujet", "<p>Bonjour</p>");

        // Assert
        assertEquals("mail-123", id);
        verify(emails).send(captor.capture());
        CreateEmailOptions sent = captor.getValue();
        assertEquals(RESEND_FROM, sent.getFrom());
        assertEquals(java.util.List.of("etudiant@ecam.be"), sent.getTo());
        assertEquals("Sujet", sent.getSubject());
        assertEquals("<p>Bonjour</p>", sent.getHtml());
        verifyNoInteractions(mailSender);
    }

    @Test
    void sendResendWrapsResendException() throws ResendException {
        // Arrange
        when(resend.emails()).thenReturn(emails);
        when(emails.send(any(CreateEmailOptions.class))).thenThrow(new ResendException("cle invalide"));

        // Act + Assert
        MailSendException ex = assertThrows(MailSendException.class,
                () -> withResend.sendResend("etudiant@ecam.be", "Sujet", "<p>x</p>"));
        assertInstanceOf(ResendException.class, ex.getCause());
    }

    @Test
    void sendResendFailsWithoutApiKey() {
        // Arrange : aucune cle API -> pas de client Resend
        EmailService noKey = new EmailService(mailSender, FROM, "", RESEND_FROM);

        // Act + Assert
        assertThrows(IllegalStateException.class,
                () -> noKey.sendResend("etudiant@ecam.be", "Sujet", "<p>x</p>"));
    }
}
