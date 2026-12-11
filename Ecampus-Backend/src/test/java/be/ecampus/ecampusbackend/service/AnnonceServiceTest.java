package be.ecampus.ecampusbackend.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNotSame;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.inOrder;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.function.Executable;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.InOrder;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.test.util.ReflectionTestUtils;

import be.ecampus.ecampusbackend.exception.ApiException;
import be.ecampus.ecampusbackend.model.Annonce;
import be.ecampus.ecampusbackend.common.Categorie;
import be.ecampus.ecampusbackend.common.NiveauPriorite;
import be.ecampus.ecampusbackend.model.User;
import be.ecampus.ecampusbackend.common.UserRole;
import be.ecampus.ecampusbackend.common.ValidationStatus;
import be.ecampus.ecampusbackend.repository.AnnonceRepository;

@ExtendWith(MockitoExtension.class)
class AnnonceServiceTest {

    @Mock
    private AnnonceRepository annonceRepository;

    @Mock
    private UserService userService;

    /** Sans consigne, verifierActif ne fait rien : le template est considéré comme actif. */
    @Mock
    private TemplateService templateService;

    @Mock
    private MessagerieService messagerieService;

    @Mock
    private Authentication authentication;

    @InjectMocks
    private AnnonceService annonceService;

    @Mock
    private ImageService imageService;

    // ------------------------------------------------------------------ helpers

    /** A user with a real id, as if loaded from the database. */
    private static User user(UserRole role) {
        User user = new User("First", "Last", role.name().toLowerCase() + "@test.com", "hash");
        user.setRole(role);
        ReflectionTestUtils.setField(user, "id", UUID.randomUUID());
        return user;
    }

    private static Annonce annonceBy(User author) {
        return new Annonce(author.getId(), Categorie.EVENEMENT, "Title", "Content");
    }

    private static void assertApiError(HttpStatus expected, Executable call) {
        ApiException exception = assertThrows(ApiException.class, call);
        assertEquals(expected, exception.getStatus());
    }

    private void loggedInAs(User user) {
        when(userService.currentUser(authentication)).thenReturn(user);
    }

    // ------------------------------------------------------------------ reading

    @Test
    void getsAllAnnonces() {
        User author = user(UserRole.USER);
        List<Annonce> annonces = List.of(annonceBy(author), annonceBy(author));
        when(annonceRepository.findAll()).thenReturn(annonces);

        assertEquals(annonces, annonceService.getAllAnnonces());
    }

    @Test
    void getsOnlyValidatedAnnonces() {
        List<Annonce> annonces = List.of(annonceBy(user(UserRole.USER)));
        when(annonceRepository.findNonExpirees(eq(ValidationStatus.VALIDE), any(Instant.class))).thenReturn(annonces);

        // Le tableau ne montre que les annonces validées et pas encore expirées.
        assertEquals(annonces, annonceService.getAllValideAnnonces());
    }

    @Test
    void getsAnnonceById() {
        UUID id = UUID.randomUUID();
        Annonce annonce = annonceBy(user(UserRole.USER));
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonce));

        assertEquals(annonce, annonceService.getAnnonceById(id));
    }

    @Test
    void anyoneSeesAValidatedAnnonce() {
        UUID id = UUID.randomUUID();
        Annonce annonce = annonceBy(user(UserRole.USER));
        annonce.setValidationStatus(ValidationStatus.VALIDE);
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonce));

        assertEquals(annonce, annonceService.getAnnonceVisible(id, authentication));
    }

    @Test
    void authorSeesHisPendingAnnonce() {
        UUID id = UUID.randomUUID();
        User author = user(UserRole.USER);
        Annonce annonce = annonceBy(author);
        loggedInAs(author);
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonce));

        assertEquals(annonce, annonceService.getAnnonceVisible(id, authentication));
    }

    @Test
    void adminSeesSomeoneElsesPendingAnnonce() {
        UUID id = UUID.randomUUID();
        Annonce annonce = annonceBy(user(UserRole.USER));
        loggedInAs(user(UserRole.ADMIN));
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonce));

        assertEquals(annonce, annonceService.getAnnonceVisible(id, authentication));
    }

    @Test
    void otherUserCannotSeeAPendingOrDeclinedAnnonce() {
        UUID id = UUID.randomUUID();
        Annonce annonce = annonceBy(user(UserRole.USER));
        annonce.setValidationStatus(ValidationStatus.DECLINE);
        loggedInAs(user(UserRole.USER));
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonce));

        // 404 et non 403 : on ne révèle pas qu'une annonce cachée existe.
        assertApiError(HttpStatus.NOT_FOUND, () -> annonceService.getAnnonceVisible(id, authentication));
    }

    @Test
    void returns404WhenAnnonceDoesNotExist() {
        UUID id = UUID.randomUUID();
        when(annonceRepository.findById(id)).thenReturn(Optional.empty());

        assertApiError(HttpStatus.NOT_FOUND, () -> annonceService.getAnnonceById(id));
    }

    // ------------------------------------------------------------------ creation

    @Test
    void createsAnnonceForTheLoggedInUser() {
        User author = user(UserRole.USER);
        loggedInAs(author);
        Annonce request = annonceBy(user(UserRole.USER)); // another author id in the JSON
        when(annonceRepository.save(any(Annonce.class))).thenAnswer(inv -> inv.getArgument(0));

        Annonce result = annonceService.createAnnonce(request, authentication);

        assertEquals(author.getId(), result.getAuteurId());
        assertEquals("Title", result.getTitre());
        assertEquals(0, result.getTemplateId());
    }

    @Test
    void ignoresModerationFieldsSentOnCreation() {
        User author = user(UserRole.USER);
        loggedInAs(author);
        Annonce request = annonceBy(author);
        request.setValidationStatus(ValidationStatus.VALIDE);
        request.setModerateurId(UUID.randomUUID());
        request.setModeratedAt(Instant.now());
        when(annonceRepository.save(any(Annonce.class))).thenAnswer(inv -> inv.getArgument(0));

        Annonce result = annonceService.createAnnonce(request, authentication);

        assertEquals(ValidationStatus.EN_ATTENTE, result.getValidationStatus());
        assertNull(result.getModerateurId());
        assertNull(result.getModeratedAt());
    }

    @Test
    void refusesAnInactiveTemplateOnCreation() {
        loggedInAs(user(UserRole.USER));
        Annonce request = annonceBy(user(UserRole.USER));
        request.setTemplateId(5);
        doThrow(ApiException.badRequest("Template indisponible : 5")).when(templateService).verifierActif(5);

        assertApiError(HttpStatus.BAD_REQUEST, () -> annonceService.createAnnonce(request, authentication));
        verify(annonceRepository, never()).save(any());
    }

    @Test
    void checksTheStandardTemplateWhenNoneIsSent() {
        loggedInAs(user(UserRole.USER));
        Annonce request = annonceBy(user(UserRole.USER));
        request.setTemplateId(null);
        when(annonceRepository.save(any(Annonce.class))).thenAnswer(inv -> inv.getArgument(0));

        annonceService.createAnnonce(request, authentication);

        verify(templateService).verifierActif(0);
    }

    @Test
    void expiresAfterOneWeekByDefault() {
        loggedInAs(user(UserRole.USER));
        Annonce request = annonceBy(user(UserRole.USER)); // pas de date d'expiration
        when(annonceRepository.save(any(Annonce.class))).thenAnswer(inv -> inv.getArgument(0));

        Instant before = Instant.now();
        Annonce result = annonceService.createAnnonce(request, authentication);

        Instant expected = before.plus(Duration.ofDays(7));
        assertTrue(!result.getExpiresAt().isBefore(expected));
        assertTrue(result.getExpiresAt().isBefore(expected.plusSeconds(60)));
    }

    @Test
    void refusesAnExpirationDateInThePast() {
        loggedInAs(user(UserRole.USER));
        Annonce request = annonceBy(user(UserRole.USER));
        request.setExpiresAt(Instant.now().minusSeconds(60));

        assertApiError(HttpStatus.BAD_REQUEST, () -> annonceService.createAnnonce(request, authentication));
        verify(annonceRepository, never()).save(any());
    }

    @Test
    void refusesAnExpirationDateMoreThanOneYearAway() {
        loggedInAs(user(UserRole.USER));
        Annonce request = annonceBy(user(UserRole.USER));
        request.setExpiresAt(Instant.now().plus(Duration.ofDays(400)));

        assertApiError(HttpStatus.BAD_REQUEST, () -> annonceService.createAnnonce(request, authentication));
        verify(annonceRepository, never()).save(any());
    }

    @Test
    void acceptsAnExpirationDateOneYearAway() {
        loggedInAs(user(UserRole.USER));
        Annonce request = annonceBy(user(UserRole.USER));
        Instant inOneYear = Instant.now().plus(Duration.ofDays(365));
        request.setExpiresAt(inOneYear);
        when(annonceRepository.save(any(Annonce.class))).thenAnswer(inv -> inv.getArgument(0));

        assertEquals(inOneYear, annonceService.createAnnonce(request, authentication).getExpiresAt());
    }

    // ------------------------------------------------------------------ update

    @Test
    void refusesAnInactiveTemplateOnUpdate() {
        UUID id = UUID.randomUUID();
        User author = user(UserRole.USER);
        loggedInAs(author);
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonceBy(author)));
        Annonce request = annonceBy(author);
        request.setTemplateId(5);
        doThrow(ApiException.badRequest("Template indisponible : 5")).when(templateService).verifierActif(5);

        assertApiError(HttpStatus.BAD_REQUEST, () -> annonceService.updateAnnonce(id, request, authentication));
        verify(annonceRepository, never()).save(any());
    }

    @Test
    void authorUpdatesContentAndAnnonceGoesBackToPending() {
        User author = user(UserRole.USER);
        User admin = user(UserRole.ADMIN);
        UUID id = UUID.randomUUID();
        Annonce existing = annonceBy(author);
        existing.setValidationStatus(ValidationStatus.VALIDE);
        existing.setModerateurId(admin.getId());
        existing.setModeratedAt(Instant.now());

        Annonce request = annonceBy(author);
        request.setTitre("New title");
        request.setTemplateId(2);
        Instant expiresAt = Instant.now().plusSeconds(86400);
        request.setExpiresAt(expiresAt);

        loggedInAs(author);
        when(annonceRepository.findById(id)).thenReturn(Optional.of(existing));
        when(annonceRepository.save(existing)).thenReturn(existing);

        Annonce result = annonceService.updateAnnonce(id, request, authentication);

        assertEquals("New title", result.getTitre());
        assertEquals(2, result.getTemplateId());
        assertEquals(expiresAt, result.getExpiresAt());
        // Content changed: moderation starts over, consistent with the database CHECKs.
        assertEquals(ValidationStatus.EN_ATTENTE, result.getValidationStatus());
        assertNull(result.getModerateurId());
        assertNull(result.getModeratedAt());
    }

    @Test
    void updateCannotSetAModerator() {
        User author = user(UserRole.USER);
        UUID id = UUID.randomUUID();
        Annonce existing = annonceBy(author);
        Annonce request = annonceBy(author);
        request.setModerateurId(UUID.randomUUID());
        request.setModeratedAt(Instant.now());

        loggedInAs(author);
        when(annonceRepository.findById(id)).thenReturn(Optional.of(existing));
        when(annonceRepository.save(existing)).thenReturn(existing);

        Annonce result = annonceService.updateAnnonce(id, request, authentication);

        assertNull(result.getModerateurId());
        assertNull(result.getModeratedAt());
    }

    @Test
    void someoneElseCannotUpdateTheAnnonce() {
        UUID id = UUID.randomUUID();
        Annonce existing = annonceBy(user(UserRole.USER));
        loggedInAs(user(UserRole.ADMIN));
        when(annonceRepository.findById(id)).thenReturn(Optional.of(existing));

        assertApiError(HttpStatus.FORBIDDEN,
                () -> annonceService.updateAnnonce(id, annonceBy(user(UserRole.USER)), authentication));
        verify(annonceRepository, never()).save(any());
    }

    // ------------------------------------------------------------------ moderation

    @Test
    void adminValidatesPendingAnnonce() {
        UUID id = UUID.randomUUID();
        User admin = user(UserRole.ADMIN);
        Annonce annonce = annonceBy(user(UserRole.USER));
        loggedInAs(admin);
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonce));
        when(annonceRepository.save(annonce)).thenReturn(annonce);

        Annonce result = annonceService.validerAnnonce(id, NiveauPriorite.STANDARD, authentication);

        assertEquals(ValidationStatus.VALIDE, result.getValidationStatus());
        assertNotNull(admin.getId());
        assertEquals(admin.getId(), result.getModerateurId());
        assertNotNull(result.getModeratedAt());
    }

    @Test
    void adminAssignsThePriorityWhenValidating() {
        UUID id = UUID.randomUUID();
        Annonce annonce = annonceBy(user(UserRole.USER));
        loggedInAs(user(UserRole.ADMIN));
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonce));
        when(annonceRepository.save(annonce)).thenReturn(annonce);

        Annonce result = annonceService.validerAnnonce(id, NiveauPriorite.A_LA_UNE, authentication);

        assertEquals(NiveauPriorite.A_LA_UNE, result.getNiveauPriorite());
    }

    @Test
    void cannotValidateWithoutAPriority() {
        UUID id = UUID.randomUUID();

        assertApiError(HttpStatus.BAD_REQUEST, () -> annonceService.validerAnnonce(id, null, authentication));
        verify(annonceRepository, never()).save(any());
    }

    // ------------------------------------------------------------------ author contact

    @Test
    void givesTheAuthorContactOfAValidatedFoundObject() {
        UUID id = UUID.randomUUID();
        User author = user(UserRole.USER);
        Annonce annonce = new Annonce(author.getId(), Categorie.OBJET_TROUVE, "Clé USB", "Trouvée");
        annonce.setValidationStatus(ValidationStatus.VALIDE);
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonce));
        when(userService.findUser(author.getId())).thenReturn(author);

        var contact = annonceService.getContactAuteur(id);

        assertEquals("First", contact.prenom());
        assertEquals(author.getMail(), contact.mail());
    }

    @Test
    void givesTheAuthorContactOfAValidatedObjectToGive() {
        UUID id = UUID.randomUUID();
        User author = user(UserRole.USER);
        Annonce annonce = new Annonce(author.getId(), Categorie.OBJET_A_DONNER, "Veste", "À donner");
        annonce.setValidationStatus(ValidationStatus.VALIDE);
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonce));
        when(userService.findUser(author.getId())).thenReturn(author);

        assertEquals(author.getMail(), annonceService.getContactAuteur(id).mail());
    }

    @Test
    void noContactForAnotherCategory() {
        UUID id = UUID.randomUUID();
        Annonce annonce = annonceBy(user(UserRole.USER)); // EVENEMENT
        annonce.setValidationStatus(ValidationStatus.VALIDE);
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonce));

        assertApiError(HttpStatus.NOT_FOUND, () -> annonceService.getContactAuteur(id));
        verify(userService, never()).findUser(any());
    }

    @Test
    void noContactForAFoundObjectNotValidatedYet() {
        UUID id = UUID.randomUUID();
        User author = user(UserRole.USER);
        Annonce annonce = new Annonce(author.getId(), Categorie.OBJET_TROUVE, "Clé USB", "Trouvée"); // EN_ATTENTE
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonce));

        assertApiError(HttpStatus.NOT_FOUND, () -> annonceService.getContactAuteur(id));
        verify(userService, never()).findUser(any());
    }

    // ------------------------------------------------------------------ priority change

    @Test
    void adminChangesThePriorityOfAnAlreadyValidatedAnnonce() {
        UUID id = UUID.randomUUID();
        Annonce annonce = annonceBy(user(UserRole.USER));
        annonce.setValidationStatus(ValidationStatus.VALIDE);
        loggedInAs(user(UserRole.ADMIN));
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonce));
        when(annonceRepository.save(annonce)).thenReturn(annonce);

        Annonce result = annonceService.changerPriorite(id, NiveauPriorite.HAUTE_PRIORITE, authentication);

        assertEquals(NiveauPriorite.HAUTE_PRIORITE, result.getNiveauPriorite());
        // Le statut de validation ne bouge pas.
        assertEquals(ValidationStatus.VALIDE, result.getValidationStatus());
    }

    @Test
    void cannotChangeThePriorityWithoutAValue() {
        UUID id = UUID.randomUUID();

        assertApiError(HttpStatus.BAD_REQUEST, () -> annonceService.changerPriorite(id, null, authentication));
        verify(annonceRepository, never()).save(any());
    }

    @Test
    void userCannotChangeThePriority() {
        UUID id = UUID.randomUUID();
        loggedInAs(user(UserRole.USER));

        assertApiError(HttpStatus.FORBIDDEN,
                () -> annonceService.changerPriorite(id, NiveauPriorite.A_LA_UNE, authentication));
        verify(annonceRepository, never()).save(any());
    }

    @Test
    void adminCannotChangeThePriorityOfHisOwnAnnonce() {
        UUID id = UUID.randomUUID();
        User admin = user(UserRole.ADMIN);
        loggedInAs(admin);
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonceBy(admin)));

        assertApiError(HttpStatus.FORBIDDEN,
                () -> annonceService.changerPriorite(id, NiveauPriorite.A_LA_UNE, authentication));
        verify(annonceRepository, never()).save(any());
    }

    @Test
    void authorCannotChooseThePriorityOnCreation() {
        loggedInAs(user(UserRole.USER));
        Annonce request = annonceBy(user(UserRole.USER));
        request.setNiveauPriorite(NiveauPriorite.A_LA_UNE);
        when(annonceRepository.save(any(Annonce.class))).thenAnswer(inv -> inv.getArgument(0));

        Annonce result = annonceService.createAnnonce(request, authentication);

        assertEquals(NiveauPriorite.STANDARD, result.getNiveauPriorite());
    }

    // ------------------------------------------------------------------ link

    @Test
    void keepsAValidHttpsLink() {
        loggedInAs(user(UserRole.USER));
        Annonce request = annonceBy(user(UserRole.USER));
        request.setLien("  https://ecam.be/inscription  ");
        when(annonceRepository.save(any(Annonce.class))).thenAnswer(inv -> inv.getArgument(0));

        Annonce result = annonceService.createAnnonce(request, authentication);

        assertEquals("https://ecam.be/inscription", result.getLien());
    }

    @Test
    void rejectsAJavascriptLink() {
        loggedInAs(user(UserRole.USER));
        Annonce request = annonceBy(user(UserRole.USER));
        request.setLien("javascript:alert(1)");

        assertApiError(HttpStatus.BAD_REQUEST, () -> annonceService.createAnnonce(request, authentication));
        verify(annonceRepository, never()).save(any());
    }

    @Test
    void blankLinkBecomesNull() {
        loggedInAs(user(UserRole.USER));
        Annonce request = annonceBy(user(UserRole.USER));
        request.setLien("   ");
        when(annonceRepository.save(any(Annonce.class))).thenAnswer(inv -> inv.getArgument(0));

        Annonce result = annonceService.createAnnonce(request, authentication);

        assertNull(result.getLien());
    }

    @Test
    void updatingAnAnnonceResetsItsPriority() {
        UUID id = UUID.randomUUID();
        User author = user(UserRole.USER);
        Annonce existing = annonceBy(author);
        existing.setNiveauPriorite(NiveauPriorite.HAUTE_PRIORITE);
        loggedInAs(author);
        when(annonceRepository.findById(id)).thenReturn(Optional.of(existing));
        when(annonceRepository.save(existing)).thenReturn(existing);

        Annonce request = annonceBy(author);
        request.setNiveauPriorite(NiveauPriorite.A_LA_UNE); // ignoré
        Annonce result = annonceService.updateAnnonce(id, request, authentication);

        assertEquals(NiveauPriorite.STANDARD, result.getNiveauPriorite());
    }

    @Test
    void superadminDeclinesPendingAnnonce() {
        UUID id = UUID.randomUUID();
        User superadmin = user(UserRole.SUPERADMIN);
        Annonce annonce = annonceBy(user(UserRole.USER));
        loggedInAs(superadmin);
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonce));
        when(annonceRepository.save(annonce)).thenReturn(annonce);

        Annonce result = annonceService.declinerAnnonce(id, authentication);

        assertEquals(ValidationStatus.DECLINE, result.getValidationStatus());
        assertEquals(superadmin.getId(), result.getModerateurId());
        assertNotNull(result.getModeratedAt());
    }

    @Test
    void adminCannotValidateOwnAnnonce() {
        UUID id = UUID.randomUUID();
        User admin = user(UserRole.ADMIN);
        loggedInAs(admin);
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonceBy(admin)));

        assertApiError(HttpStatus.FORBIDDEN, () -> annonceService.validerAnnonce(id, NiveauPriorite.STANDARD, authentication));
        verify(annonceRepository, never()).save(any());
    }

    @Test
    void adminCannotDeclineOwnAnnonce() {
        UUID id = UUID.randomUUID();
        User admin = user(UserRole.ADMIN);
        loggedInAs(admin);
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonceBy(admin)));

        assertApiError(HttpStatus.FORBIDDEN, () -> annonceService.declinerAnnonce(id, authentication));
        verify(annonceRepository, never()).save(any());
    }

    @Test
    void cannotValidateAlreadyModeratedAnnonce() {
        UUID id = UUID.randomUUID();
        Annonce annonce = annonceBy(user(UserRole.USER));
        annonce.setValidationStatus(ValidationStatus.DECLINE);
        loggedInAs(user(UserRole.ADMIN));
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonce));

        assertApiError(HttpStatus.BAD_REQUEST, () -> annonceService.validerAnnonce(id, NiveauPriorite.STANDARD, authentication));
        verify(annonceRepository, never()).save(any());
    }

    @Test
    void cannotDeclineAlreadyModeratedAnnonce() {
        UUID id = UUID.randomUUID();
        Annonce annonce = annonceBy(user(UserRole.USER));
        annonce.setValidationStatus(ValidationStatus.VALIDE);
        loggedInAs(user(UserRole.ADMIN));
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonce));

        assertApiError(HttpStatus.BAD_REQUEST, () -> annonceService.declinerAnnonce(id, authentication));
        verify(annonceRepository, never()).save(any());
    }

    // ------------------------------------------------------------------ back to pending

    @Test
    void adminPutsAValidatedAnnonceBackToPending() {
        UUID id = UUID.randomUUID();
        Annonce annonce = annonceBy(user(UserRole.USER));
        annonce.setValidationStatus(ValidationStatus.VALIDE);
        annonce.setNiveauPriorite(NiveauPriorite.A_LA_UNE);
        annonce.setModerateurId(UUID.randomUUID());
        loggedInAs(user(UserRole.ADMIN));
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonce));
        when(annonceRepository.save(annonce)).thenReturn(annonce);

        Annonce result = annonceService.remettreEnAttente(id, authentication);

        assertEquals(ValidationStatus.EN_ATTENTE, result.getValidationStatus());
        assertEquals(NiveauPriorite.STANDARD, result.getNiveauPriorite());
        assertNull(result.getModerateurId());
        assertNull(result.getModeratedAt());
    }

    @Test
    void adminPutsADeclinedAnnonceBackToPending() {
        UUID id = UUID.randomUUID();
        Annonce annonce = annonceBy(user(UserRole.USER));
        annonce.setValidationStatus(ValidationStatus.DECLINE);
        loggedInAs(user(UserRole.ADMIN));
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonce));
        when(annonceRepository.save(annonce)).thenReturn(annonce);

        Annonce result = annonceService.remettreEnAttente(id, authentication);

        assertEquals(ValidationStatus.EN_ATTENTE, result.getValidationStatus());
    }

    @Test
    void cannotPutAPendingAnnonceBackToPending() {
        UUID id = UUID.randomUUID();
        Annonce annonce = annonceBy(user(UserRole.USER)); // EN_ATTENTE
        loggedInAs(user(UserRole.ADMIN));
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonce));

        assertApiError(HttpStatus.BAD_REQUEST, () -> annonceService.remettreEnAttente(id, authentication));
        verify(annonceRepository, never()).save(any());
    }

    @Test
    void adminCannotPutHisOwnAnnonceBackToPending() {
        UUID id = UUID.randomUUID();
        User admin = user(UserRole.ADMIN);
        Annonce annonce = annonceBy(admin);
        annonce.setValidationStatus(ValidationStatus.VALIDE);
        loggedInAs(admin);
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonce));

        assertApiError(HttpStatus.FORBIDDEN, () -> annonceService.remettreEnAttente(id, authentication));
        verify(annonceRepository, never()).save(any());
    }

    @Test
    void regularUserCannotValidateAnnonce() {
        loggedInAs(user(UserRole.USER));

        assertApiError(HttpStatus.FORBIDDEN,
                () -> annonceService.validerAnnonce(UUID.randomUUID(), NiveauPriorite.STANDARD, authentication));
        verify(annonceRepository, never()).findById(any());
        verify(annonceRepository, never()).save(any());
    }

    @Test
    void regularUserCannotDeclineAnnonce() {
        loggedInAs(user(UserRole.USER));

        assertApiError(HttpStatus.FORBIDDEN,
                () -> annonceService.declinerAnnonce(UUID.randomUUID(), authentication));
        verify(annonceRepository, never()).findById(any());
        verify(annonceRepository, never()).save(any());
    }

    // ------------------------------------------------------------------ deletion

    @Test
    void authorDeletesOwnAnnonce() {
        UUID id = UUID.randomUUID();
        User author = user(UserRole.USER);
        Annonce annonce = annonceBy(author);
        loggedInAs(author);
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonce));

        annonceService.deleteAnnonce(id, authentication);

        InOrder order = inOrder(imageService, annonceRepository);
        order.verify(imageService).deleteAllByAnnonceId(id);
        order.verify(annonceRepository).delete(annonce);
    }

    @Test
    void adminCannotDeleteSomeoneElsesAnnonceWithoutAMotive() {
        UUID id = UUID.randomUUID();
        loggedInAs(user(UserRole.ADMIN));
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonceBy(user(UserRole.USER))));

        // La simple suppression est réservée à l'auteur : un admin passe par supprimerParAdmin.
        assertApiError(HttpStatus.FORBIDDEN, () -> annonceService.deleteAnnonce(id, authentication));
        verify(annonceRepository, never()).delete(any());
        verify(imageService, never()).deleteAllByAnnonceId(any());
    }

    @Test
    void adminDeletesWithAMotiveSentToTheAuthor() {
        UUID id = UUID.randomUUID();
        User admin = user(UserRole.ADMIN);
        Annonce annonce = annonceBy(user(UserRole.USER));
        loggedInAs(admin);
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonce));

        annonceService.supprimerParAdmin(id, "  Contenu publicitaire interdit  ", authentication);

        verify(messagerieService).ouvrirConversationPourAnnonce(
                eq(id), eq(admin.getId()), contains("Motif : Contenu publicitaire interdit"));
        InOrder order = inOrder(imageService, annonceRepository);
        order.verify(imageService).deleteAllByAnnonceId(id);
        order.verify(annonceRepository).delete(annonce);
    }

    @Test
    void adminDeletionRequiresAMotive() {
        loggedInAs(user(UserRole.ADMIN));

        assertApiError(HttpStatus.BAD_REQUEST,
                () -> annonceService.supprimerParAdmin(UUID.randomUUID(), "   ", authentication));
        verify(messagerieService, never()).ouvrirConversationPourAnnonce(any(), any(), anyString());
        verify(annonceRepository, never()).delete(any());
        verify(imageService, never()).deleteAllByAnnonceId(any());
    }

    @Test
    void regularUserCannotUseAdminDeletion() {
        loggedInAs(user(UserRole.USER));

        assertApiError(HttpStatus.FORBIDDEN,
                () -> annonceService.supprimerParAdmin(UUID.randomUUID(), "Motif", authentication));
        verify(annonceRepository, never()).delete(any());
        verify(imageService, never()).deleteAllByAnnonceId(any());
    }

    @Test
    void adminCannotUseAdminDeletionOnOwnAnnonce() {
        UUID id = UUID.randomUUID();
        User admin = user(UserRole.ADMIN);
        loggedInAs(admin);
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonceBy(admin)));

        assertApiError(HttpStatus.FORBIDDEN, () -> annonceService.supprimerParAdmin(id, "Motif", authentication));
        verify(annonceRepository, never()).delete(any());
        verify(imageService, never()).deleteAllByAnnonceId(any());
    }

    @Test
    void regularUserCannotDeleteSomeoneElsesAnnonce() {
        UUID id = UUID.randomUUID();
        loggedInAs(user(UserRole.USER));
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonceBy(user(UserRole.USER))));

        assertApiError(HttpStatus.FORBIDDEN, () -> annonceService.deleteAnnonce(id, authentication));
        verify(annonceRepository, never()).delete(any());
        verify(imageService, never()).deleteAllByAnnonceId(any());
    }

    @Test
    void returns404WhenDeletingAMissingAnnonce() {
        UUID id = UUID.randomUUID();
        loggedInAs(user(UserRole.ADMIN));
        when(annonceRepository.findById(id)).thenReturn(Optional.empty());

        assertApiError(HttpStatus.NOT_FOUND, () -> annonceService.deleteAnnonce(id, authentication));
        verify(annonceRepository, never()).delete(any());
        verify(imageService, never()).deleteAllByAnnonceId(any());
    }

    @Test
    void savedAnnonceIsANewEntityNotTheClientObject() {
        User author = user(UserRole.USER);
        loggedInAs(author);
        Annonce request = annonceBy(author);
        ArgumentCaptor<Annonce> saved = ArgumentCaptor.forClass(Annonce.class);
        when(annonceRepository.save(saved.capture())).thenAnswer(inv -> inv.getArgument(0));

        annonceService.createAnnonce(request, authentication);

        // A client-supplied id would otherwise turn the INSERT into an UPDATE of an existing row.
        assertNotSame(request, saved.getValue());
        assertNull(saved.getValue().getId());
    }

    @Test
    void getsAllAnnoncesByAuteurWhenNoStatusIsSpecified() {
        User author = user(UserRole.USER);
        List<Annonce> annonces = List.of(
                annonceBy(author),
                annonceBy(author)
        );

        when(annonceRepository.findByAuteurId(author.getId()))
                .thenReturn(annonces);

        List<Annonce> result = annonceService.getAnnoncesByAuteur(
                author.getId(), null
        );

        assertEquals(annonces, result);

        verify(annonceRepository).findByAuteurId(author.getId());
        verify(annonceRepository, never())
                .findByAuteurIdAndValidationStatus(any(), any());
    }

    @Test
    void getsAnnoncesByAuteurFilteredByPendingStatus() {
        User author = user(UserRole.USER);
        List<Annonce> annonces = List.of(annonceBy(author));

        when(annonceRepository.findByAuteurIdAndValidationStatus(
                author.getId(), ValidationStatus.EN_ATTENTE))
                .thenReturn(annonces);

        List<Annonce> result = annonceService.getAnnoncesByAuteur(
                author.getId(), ValidationStatus.EN_ATTENTE
        );

        assertEquals(annonces, result);

        verify(annonceRepository).findByAuteurIdAndValidationStatus(
                author.getId(), ValidationStatus.EN_ATTENTE
        );

        verify(annonceRepository, never())
                .findByAuteurId(any());
    }

    @Test
    void getsAnnoncesByAuteurFilteredByValidatedStatus() {
        User author = user(UserRole.USER);
        List<Annonce> annonces = List.of(annonceBy(author));

        when(annonceRepository.findByAuteurIdAndValidationStatus(
                author.getId(), ValidationStatus.VALIDE))
                .thenReturn(annonces);

        List<Annonce> result = annonceService.getAnnoncesByAuteur(
                author.getId(), ValidationStatus.VALIDE
        );

        assertEquals(annonces, result);

        verify(annonceRepository).findByAuteurIdAndValidationStatus(
                author.getId(), ValidationStatus.VALIDE
        );
    }

    @Test
    void doesNotDeleteAnnonceWhenImageDeletionFails() {
        UUID id = UUID.randomUUID();
        User author = user(UserRole.USER);
        Annonce annonce = annonceBy(author);
        loggedInAs(author);
        when(annonceRepository.findById(id)).thenReturn(Optional.of(annonce));
        doThrow(new ApiException(HttpStatus.BAD_GATEWAY, "Erreur Storage"))
                .when(imageService).deleteAllByAnnonceId(id);

        assertApiError(HttpStatus.BAD_GATEWAY, () -> annonceService.deleteAnnonce(id, authentication));
        verify(annonceRepository, never()).delete(any());
    }

    // ---------------------------------------------------------- pending annonces
    @Test
    void adminGetsAllPendingAnnonces() {
        User admin = user(UserRole.ADMIN);
        User author = user(UserRole.USER);

        List<Annonce> annonces = List.of(
                annonceBy(author),
                annonceBy(user(UserRole.USER))
        );

        loggedInAs(admin);

        when(annonceRepository.findByValidationStatus(ValidationStatus.EN_ATTENTE))
                .thenReturn(annonces);

        List<Annonce> result = annonceService.getAllPendingAnnonces(authentication);

        assertEquals(annonces, result);

        verify(annonceRepository).findByValidationStatus(ValidationStatus.EN_ATTENTE);
    }

    @Test
    void superadminGetsAllPendingAnnonces() {
        User superadmin = user(UserRole.SUPERADMIN);
        List<Annonce> annonces = List.of(annonceBy(user(UserRole.USER)));

        loggedInAs(superadmin);

        when(annonceRepository.findByValidationStatus(ValidationStatus.EN_ATTENTE))
                .thenReturn(annonces);

        List<Annonce> result = annonceService.getAllPendingAnnonces(authentication);

        assertEquals(annonces, result);

        verify(annonceRepository).findByValidationStatus(ValidationStatus.EN_ATTENTE);
    }

    @Test
    void regularUserCannotGetPendingAnnonces() {
        loggedInAs(user(UserRole.USER));

        assertApiError(
                HttpStatus.FORBIDDEN,
                () -> annonceService.getAllPendingAnnonces(authentication)
        );

        verify(annonceRepository, never()).findByValidationStatus(any());
    }

    @Test
    void returnsEmptyListWhenThereAreNoPendingAnnonces() {
        loggedInAs(user(UserRole.ADMIN));

        when(annonceRepository.findByValidationStatus(ValidationStatus.EN_ATTENTE))
                .thenReturn(List.of());

        List<Annonce> result = annonceService.getAllPendingAnnonces(authentication);

        assertNotNull(result);
        assertEquals(0, result.size());
    }

    @Test
    void pendingAnnoncesQueryDoesNotReturnValidatedAnnonces() {
        User admin = user(UserRole.ADMIN);
        loggedInAs(admin);

        List<Annonce> pending = List.of(annonceBy(user(UserRole.USER)));

        when(annonceRepository.findByValidationStatus(ValidationStatus.EN_ATTENTE))
                .thenReturn(pending);

        List<Annonce> result = annonceService.getAllPendingAnnonces(authentication);

        assertEquals(pending, result);

        verify(annonceRepository).findByValidationStatus(ValidationStatus.EN_ATTENTE);
        verify(annonceRepository, never())
                .findByValidationStatus(ValidationStatus.VALIDE);
    }
}
