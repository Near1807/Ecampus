package be.ecampus.ecampusbackend.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.LockedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.test.util.ReflectionTestUtils;

import be.ecampus.ecampusbackend.common.ConnexionStatus;
import be.ecampus.ecampusbackend.common.UserStatus;
import be.ecampus.ecampusbackend.dto.AuthDtos.LoginRequest;
import be.ecampus.ecampusbackend.dto.AuthDtos.LoginResponse;
import be.ecampus.ecampusbackend.dto.AuthDtos.VerifyRequest;
import be.ecampus.ecampusbackend.exception.ApiException;
import be.ecampus.ecampusbackend.model.User;
import be.ecampus.ecampusbackend.repository.UserRepository;
import be.ecampus.ecampusbackend.security.JwtService;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    private static final String MAIL = "ada@ecam.be";
    private static final String PASSWORD = "motdepasse";

    @Mock
    private AuthenticationManager authenticationManager;

    @Mock
    private UserRepository userRepository;

    @Mock
    private ConnexionService connexionService;

    @Mock
    private TwoFactorService twoFactorService;

    @Mock
    private JwtService jwtService;

    @InjectMocks
    private AuthService authService;

    private static User user() {
        User user = new User("Ada", "Lovelace", MAIL, "hash");
        ReflectionTestUtils.setField(user, "id", UUID.randomUUID());
        return user;
    }

    private User existingUser() {
        User user = user();
        when(userRepository.findByMailIgnoreCase(MAIL)).thenReturn(Optional.of(user));
        return user;
    }

    private static HttpStatus statusOf(Runnable call) {
        return assertThrows(ApiException.class, call::run).getStatus();
    }

    // ------------------------------------------------------------------ login

    @Test
    void validCredentialsWithout2faReturnAnAccessTokenAndLogASuccess() {
        User user = existingUser();
        when(twoFactorService.isRequired(user)).thenReturn(false);
        when(jwtService.createAccessToken(user)).thenReturn("access-token");

        LoginResponse response = authService.login(new LoginRequest("  ADA@ecam.be ", PASSWORD));

        assertEquals("access-token", response.accessToken());
        assertFalse(response.mfaRequired());
        assertNull(response.challengeToken());
        verify(authenticationManager).authenticate(
                UsernamePasswordAuthenticationToken.unauthenticated(MAIL, PASSWORD));
        verify(connexionService).enregistrer(user.getId(), ConnexionStatus.REUSSIE);
    }

    @Test
    void wrongPasswordGives401AndLogsAFailure() {
        User user = existingUser();
        when(authenticationManager.authenticate(any())).thenThrow(new BadCredentialsException("bad"));

        assertEquals(HttpStatus.UNAUTHORIZED, statusOf(() -> authService.login(new LoginRequest(MAIL, "faux"))));

        verify(connexionService).enregistrer(user.getId(), ConnexionStatus.ECHOUEE);
        verify(jwtService, never()).createAccessToken(any());
    }

    @Test
    void unknownMailGives401WithoutLogging() {
        when(userRepository.findByMailIgnoreCase(MAIL)).thenReturn(Optional.empty());
        when(authenticationManager.authenticate(any())).thenThrow(new BadCredentialsException("bad"));

        assertEquals(HttpStatus.UNAUTHORIZED, statusOf(() -> authService.login(new LoginRequest(MAIL, PASSWORD))));

        verify(connexionService, never()).enregistrer(any(), any());
    }

    @Test
    void blockedAccountGives403AndLogsAFailure() {
        User user = existingUser();
        when(authenticationManager.authenticate(any())).thenThrow(new LockedException("locked"));

        assertEquals(HttpStatus.FORBIDDEN, statusOf(() -> authService.login(new LoginRequest(MAIL, PASSWORD))));

        verify(connexionService).enregistrer(user.getId(), ConnexionStatus.ECHOUEE);
        verify(jwtService, never()).createAccessToken(any());
    }

    @Test
    void tooManyRecentFailuresGives429WithoutCheckingThePassword() {
        User user = existingUser();
        when(connexionService.nombreEchecsRecents(user.getId(), AuthService.FAILURE_WINDOW))
                .thenReturn((long) AuthService.MAX_FAILURES);

        assertEquals(HttpStatus.TOO_MANY_REQUESTS,
                statusOf(() -> authService.login(new LoginRequest(MAIL, PASSWORD))));

        verify(authenticationManager, never()).authenticate(any());
    }

    @Test
    void required2faReturnsOnlyAChallengeToken() {
        User user = existingUser();
        when(twoFactorService.isRequired(user)).thenReturn(true);
        when(jwtService.createChallengeToken(user)).thenReturn("challenge-token");

        LoginResponse response = authService.login(new LoginRequest(MAIL, PASSWORD));

        assertTrue(response.mfaRequired());
        assertEquals("challenge-token", response.challengeToken());
        assertNull(response.accessToken());
        verify(twoFactorService).sendCode(user);
        verify(jwtService, never()).createAccessToken(any());
        verify(connexionService, never()).enregistrer(any(), any());
    }

    // ------------------------------------------------------------------ 2FA

    @Test
    void invalidChallengeTokenGives401() {
        when(jwtService.validateChallengeToken("bad")).thenThrow(new BadJwtException("bad"));

        assertEquals(HttpStatus.UNAUTHORIZED,
                statusOf(() -> authService.verify(new VerifyRequest("bad", "123456"))));
    }

    @Test
    void wrongCodeGives401AndLogsAFailure() {
        User user = existingUser();
        when(jwtService.validateChallengeToken("challenge")).thenReturn(MAIL);
        when(twoFactorService.verifyCode(user, "000000")).thenReturn(false);

        assertEquals(HttpStatus.UNAUTHORIZED,
                statusOf(() -> authService.verify(new VerifyRequest("challenge", "000000"))));

        verify(connexionService).enregistrer(user.getId(), ConnexionStatus.ECHOUEE);
        verify(jwtService, never()).createAccessToken(any());
    }

    @Test
    void rightCodeReturnsAnAccessTokenAndLogsASuccess() {
        User user = existingUser();
        when(jwtService.validateChallengeToken("challenge")).thenReturn(MAIL);
        when(twoFactorService.verifyCode(user, "123456")).thenReturn(true);
        when(jwtService.createAccessToken(user)).thenReturn("access-token");

        LoginResponse response = authService.verify(new VerifyRequest("challenge", "123456"));

        assertEquals("access-token", response.accessToken());
        verify(connexionService).enregistrer(user.getId(), ConnexionStatus.REUSSIE);
    }

    @Test
    void blockedAccountCannotFinishThe2fa() {
        User user = existingUser();
        user.setStatus(UserStatus.BLOQUE);
        when(jwtService.validateChallengeToken("challenge")).thenReturn(MAIL);

        assertEquals(HttpStatus.FORBIDDEN,
                statusOf(() -> authService.verify(new VerifyRequest("challenge", "123456"))));

        verify(twoFactorService, never()).verifyCode(any(), any());
    }
}
