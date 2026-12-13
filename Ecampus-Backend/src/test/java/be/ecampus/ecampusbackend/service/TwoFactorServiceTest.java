package be.ecampus.ecampusbackend.service;

import be.ecampus.ecampusbackend.exception.ApiException;
import be.ecampus.ecampusbackend.model.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.mail.MailSendException;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TwoFactorServiceTest {

    private static final String MAIL = "ada@ecam.be";

    @Mock
    private EmailService emailService;

    private TwoFactorService twoFactorService;
    private User user;

    @BeforeEach
    void setUp() {
        twoFactorService = new TwoFactorService(emailService);
        user = new User("Ada", "Lovelace", MAIL, "hash");
        ReflectionTestUtils.setField(user, "id", UUID.randomUUID());
    }

    /** Envoie un code et le recupere dans la version texte du mail. */
    private String sendAndCaptureCode() {
        ArgumentCaptor<String> html = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<String> text = ArgumentCaptor.forClass(String.class);
        twoFactorService.sendCode(user);
        verify(emailService).sendHtmlEmail(eq(MAIL), anyString(), html.capture(), text.capture());

        Matcher m = Pattern.compile("(\\d{6})").matcher(text.getValue());
        assertTrue(m.find(), "le mail texte doit contenir un code a 6 chiffres");
        String code = m.group(1);

        // Le HTML contient le code et la duree, sans marqueur restant
        assertTrue(html.getValue().contains(code));
        assertTrue(html.getValue().contains("<strong>5</strong>"));
        assertFalse(html.getValue().contains("{{"));
        return code;
    }

    @Test
    void sentCodeIsAcceptedOnce() {
        String code = sendAndCaptureCode();

        assertTrue(twoFactorService.verifyCode(user, code));
        assertFalse(twoFactorService.verifyCode(user, code));
    }

    @Test
    void wrongCodeIsRejected() {
        String code = sendAndCaptureCode();
        String wrong = code.equals("000000") ? "111111" : "000000";

        assertFalse(twoFactorService.verifyCode(user, wrong));
        assertTrue(twoFactorService.verifyCode(user, code));
    }

    @Test
    void mailFailureGives503AndDiscardsCode() {
        doThrow(new MailSendException("Resend indisponible"))
                .when(emailService).sendHtmlEmail(anyString(), anyString(), anyString(), anyString());

        ApiException ex = assertThrows(ApiException.class, () -> twoFactorService.sendCode(user));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, ex.getStatus());
        assertFalse(twoFactorService.verifyCode(user, "000000"));
    }
}
