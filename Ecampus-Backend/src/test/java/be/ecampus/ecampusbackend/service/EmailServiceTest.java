package be.ecampus.ecampusbackend.service;

import com.resend.Resend;
import com.resend.core.exception.ResendException;
import com.resend.services.emails.Emails;
import com.resend.services.emails.model.CreateEmailOptions;
import com.resend.services.emails.model.CreateEmailResponse;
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
    private static final String RESEND_FROM = "onboarding@resend.dev";

    @Mock
    private JavaMailSender mailSender;

    @Mock
    private Resend resend;

    @Mock
    private Emails emails;

    private EmailService emailService;

    @BeforeEach
    void setUp() {
        // @InjectMocks ne sait pas injecter le String "from", on construit donc le service a la main
        emailService = new EmailService(mailSender, FROM, resend, RESEND_FROM);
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
        String id = emailService.sendResend("etudiant@ecam.be", "Sujet", "<p>Bonjour</p>");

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
                () -> emailService.sendResend("etudiant@ecam.be", "Sujet", "<p>x</p>"));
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
