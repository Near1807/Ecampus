package be.ecampus.ecampusbackend.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.test.util.ReflectionTestUtils;

import be.ecampus.ecampusbackend.dto.ConnexionDtos.ConnexionResponse;
import be.ecampus.ecampusbackend.dto.UserDtos.PageResponse;
import be.ecampus.ecampusbackend.exception.ApiException;
import be.ecampus.ecampusbackend.model.Connexion;
import be.ecampus.ecampusbackend.common.ConnexionStatus;
import be.ecampus.ecampusbackend.model.User;
import be.ecampus.ecampusbackend.common.UserRole;
import be.ecampus.ecampusbackend.repository.ConnexionRepository;
import be.ecampus.ecampusbackend.repository.UserRepository;

@ExtendWith(MockitoExtension.class)
class ConnexionServiceTest {

    @Mock
    private ConnexionRepository connexionRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private UserService userService;

    @Mock
    private Authentication authentication;

    @InjectMocks
    private ConnexionService connexionService;

    private static final PageRequest PAGE = PageRequest.of(0, 20);

    private static User user(UserRole role) {
        User user = new User("First", "Last", UUID.randomUUID() + "@test.com", "hash");
        user.setRole(role);
        ReflectionTestUtils.setField(user, "id", UUID.randomUUID());
        return user;
    }

    // ------------------------------------------------------------------ écriture

    @Test
    void enregistrerSavesALineWithTheGivenUserAndStatus() {
        UUID userId = UUID.randomUUID();

        connexionService.enregistrer(userId, ConnexionStatus.REUSSIE);

        ArgumentCaptor<Connexion> captor = ArgumentCaptor.forClass(Connexion.class);
        verify(connexionRepository).save(captor.capture());
        assertEquals(userId, captor.getValue().getUserId());
        assertEquals(ConnexionStatus.REUSSIE, captor.getValue().getStatus());
    }

    @Test
    void enregistrerParMailLogsAnExistingUser() {
        User user = user(UserRole.USER);
        when(userRepository.findByMailIgnoreCase(user.getMail())).thenReturn(Optional.of(user));

        connexionService.enregistrerParMail("  " + user.getMail() + " ", ConnexionStatus.ECHOUEE);

        ArgumentCaptor<Connexion> captor = ArgumentCaptor.forClass(Connexion.class);
        verify(connexionRepository).save(captor.capture());
        assertEquals(user.getId(), captor.getValue().getUserId());
        assertEquals(ConnexionStatus.ECHOUEE, captor.getValue().getStatus());
    }

    @Test
    void enregistrerParMailIgnoresAnUnknownMail() {
        when(userRepository.findByMailIgnoreCase("inconnu@test.com")).thenReturn(Optional.empty());

        connexionService.enregistrerParMail("inconnu@test.com", ConnexionStatus.ECHOUEE);

        verify(connexionRepository, never()).save(any());
    }

    @Test
    void enregistrerParMailIgnoresABlankMail() {
        connexionService.enregistrerParMail("  ", ConnexionStatus.ECHOUEE);

        verify(userRepository, never()).findByMailIgnoreCase(any());
        verify(connexionRepository, never()).save(any());
    }

    // ------------------------------------------------------------------ requêtes utilitaires

    @Test
    void nombreEchecsRecentsCountsFailuresInsideTheWindow() {
        UUID userId = UUID.randomUUID();
        when(connexionRepository.countByUserIdAndStatusAndDateHeureAfter(
                eq(userId), eq(ConnexionStatus.ECHOUEE), any(Instant.class))).thenReturn(3L);

        Instant before = Instant.now().minus(Duration.ofMinutes(15));
        assertEquals(3L, connexionService.nombreEchecsRecents(userId, Duration.ofMinutes(15)));

        ArgumentCaptor<Instant> since = ArgumentCaptor.forClass(Instant.class);
        verify(connexionRepository).countByUserIdAndStatusAndDateHeureAfter(
                eq(userId), eq(ConnexionStatus.ECHOUEE), since.capture());
        assertTrue(!since.getValue().isBefore(before), "la fenêtre commence il y a 15 minutes");
    }

    @Test
    void derniereConnexionReussieReturnsItsDate() {
        UUID userId = UUID.randomUUID();
        Connexion connexion = new Connexion(userId, ConnexionStatus.REUSSIE);
        when(connexionRepository.findFirstByUserIdAndStatusOrderByDateHeureDesc(userId, ConnexionStatus.REUSSIE))
                .thenReturn(Optional.of(connexion));

        assertEquals(Optional.of(connexion.getDateHeure()), connexionService.derniereConnexionReussie(userId));
    }

    // ------------------------------------------------------------------ historique

    @Test
    void historiqueMoiReturnsTheCurrentUserHistory() {
        User me = user(UserRole.USER);
        when(userService.currentUser(authentication)).thenReturn(me);
        Connexion connexion = new Connexion(me.getId(), ConnexionStatus.REUSSIE);
        when(connexionRepository.findByUserIdOrderByDateHeureDesc(me.getId(), PAGE))
                .thenReturn(new PageImpl<>(List.of(connexion), PAGE, 1));

        PageResponse<ConnexionResponse> result = connexionService.historiqueMoi(authentication, PAGE);

        assertEquals(1, result.totalElements());
        assertEquals(me.getId(), result.content().get(0).userId());
        assertEquals(ConnexionStatus.REUSSIE, result.content().get(0).status());
    }

    @Test
    void aUserCannotReadAnotherUsersHistory() {
        User me = user(UserRole.USER);
        when(userService.currentUser(authentication)).thenReturn(me);

        ApiException e = assertThrows(ApiException.class,
                () -> connexionService.historiqueUtilisateur(authentication, UUID.randomUUID(), PAGE));

        assertEquals(HttpStatus.FORBIDDEN, e.getStatus());
        verify(connexionRepository, never()).findByUserIdOrderByDateHeureDesc(any(), any());
    }

    @Test
    void aUserCanReadTheirOwnHistoryById() {
        User me = user(UserRole.USER);
        when(userService.currentUser(authentication)).thenReturn(me);
        when(userRepository.existsById(me.getId())).thenReturn(true);
        when(connexionRepository.findByUserIdOrderByDateHeureDesc(me.getId(), PAGE))
                .thenReturn(new PageImpl<>(List.of(), PAGE, 0));

        assertEquals(0, connexionService.historiqueUtilisateur(authentication, me.getId(), PAGE).totalElements());
    }

    @Test
    void anAdminCanReadAnyHistory() {
        User admin = user(UserRole.ADMIN);
        UUID target = UUID.randomUUID();
        when(userService.currentUser(authentication)).thenReturn(admin);
        when(userRepository.existsById(target)).thenReturn(true);
        when(connexionRepository.findByUserIdOrderByDateHeureDesc(target, PAGE))
                .thenReturn(new PageImpl<>(List.of(new Connexion(target, ConnexionStatus.ECHOUEE)), PAGE, 1));

        PageResponse<ConnexionResponse> result = connexionService.historiqueUtilisateur(authentication, target, PAGE);

        assertEquals(target, result.content().get(0).userId());
    }

    @Test
    void anAdminGets404ForAnUnknownUser() {
        User admin = user(UserRole.SUPERADMIN);
        UUID target = UUID.randomUUID();
        when(userService.currentUser(authentication)).thenReturn(admin);
        when(userRepository.existsById(target)).thenReturn(false);

        ApiException e = assertThrows(ApiException.class,
                () -> connexionService.historiqueUtilisateur(authentication, target, PAGE));

        assertEquals(HttpStatus.NOT_FOUND, e.getStatus());
    }
}
