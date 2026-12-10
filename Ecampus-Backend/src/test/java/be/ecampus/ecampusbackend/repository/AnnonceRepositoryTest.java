package be.ecampus.ecampusbackend.repository;

import static be.ecampus.ecampusbackend.repository.ConstraintAssertions.assertViolates;

import java.util.List;
import be.ecampus.ecampusbackend.model.Annonce;
import be.ecampus.ecampusbackend.common.Categorie;
import be.ecampus.ecampusbackend.model.User;
import be.ecampus.ecampusbackend.common.ValidationStatus;

import jakarta.persistence.EntityManager;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

@DataJpaTest
@AutoConfigureTestDatabase(
        replace = AutoConfigureTestDatabase.Replace.NONE
)
public class AnnonceRepositoryTest {

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private AnnonceRepository annonceRepository;

    @Autowired
    private UserRepository userRepository;

    private User createUser(String firstname, String lastname, String mail) {
        return userRepository.saveAndFlush(
                UserTestFactory.createUser(firstname, lastname, mail));
    }

    private Annonce createAnnonce(UUID authorId, String title) {
        return annonceRepository.saveAndFlush(
                new Annonce(
                        authorId,
                        Categorie.EVENEMENT,
                        title,
                        "Test content"
                )
        );
    }

    /** Annonce validée par moderator, avec la date d'expiration donnée (null = aucune). */
    private Annonce createValidated(UUID authorId, UUID moderatorId, String title, Instant expiresAt) {
        Annonce annonce = new Annonce(authorId, Categorie.EVENEMENT, title, "Test content");
        annonce.setValidationStatus(ValidationStatus.VALIDE);
        annonce.setModerateurId(moderatorId);
        annonce.setModeratedAt(annonce.getCreatedAt().plusSeconds(1));
        annonce.setExpiresAt(expiresAt);
        return annonceRepository.saveAndFlush(annonce);
    }

    @Test
    void findsOnlyNonExpiredAnnonces() {
        User author = createUser("Ada", "Lovelace", "ada@example.com");
        User moderator = createUser("Grace", "Hopper", "grace@example.com");
        Instant start = Instant.now();

        Annonce expired = createValidated(author.getId(), moderator.getId(), "Expired", start.plus(Duration.ofDays(5)));
        Annonce stillVisible = createValidated(author.getId(), moderator.getId(), "Visible", start.plus(Duration.ofDays(20)));
        Annonce noExpiry = createValidated(author.getId(), moderator.getId(), "No expiry", null);

        // On se place 10 jours plus tard : la première annonce a expiré entre-temps.
        List<UUID> ids = annonceRepository
                .findNonExpirees(ValidationStatus.VALIDE, start.plus(Duration.ofDays(10)))
                .stream().map(Annonce::getId).toList();

        assertFalse(ids.contains(expired.getId()));
        assertTrue(ids.contains(stillVisible.getId()));
        assertTrue(ids.contains(noExpiry.getId()));
    }

    @Test
    void findsAnnoncesByAuteurId() {

        // Arrange
        User author = createUser(
                "Ada", "Lovelace", "ada@example.com"
        );

        User anotherAuthor = createUser(
                "Grace", "Hopper", "grace@example.com"
        );

        Annonce first = createAnnonce(author.getId(), "First announcement");
        Annonce second = createAnnonce(author.getId(), "Second announcement");

        createAnnonce(anotherAuthor.getId(), "Other announcement");

        // Act
        var result = annonceRepository.findByAuteurId(author.getId());

        // Assert
        assertEquals(2, result.size());
        assertTrue(result.stream().anyMatch(a -> a.getId().equals(first.getId())));
        assertTrue(result.stream().anyMatch(a -> a.getId().equals(second.getId())));
    }

    @Test
    void findsAnnoncesByAuteurIdAndValidationStatus() {

        // Arrange
        User author = createUser(
                "Ada", "Lovelace", "ada@example.com"
        );

        User moderator = createUser(
                "Grace", "Hopper", "grace@example.com"
        );

        Annonce pending = createAnnonce(
                author.getId(), "Pending announcement"
        );

        Annonce validated = createAnnonce(
                author.getId(), "Validated announcement"
        );

        validated.setValidationStatus(ValidationStatus.VALIDE);
        validated.setModerateurId(moderator.getId());
        validated.setModeratedAt(Instant.now().plusSeconds(5));

        annonceRepository.saveAndFlush(validated);

        // Act
        var pendingResult = annonceRepository
                .findByAuteurIdAndValidationStatus(
                        author.getId(),
                        ValidationStatus.EN_ATTENTE
                );

        var validatedResult = annonceRepository
                .findByAuteurIdAndValidationStatus(
                        author.getId(),
                        ValidationStatus.VALIDE
                );

        // Assert
        assertEquals(1, pendingResult.size());
        assertEquals(pending.getId(), pendingResult.get(0).getId());

        assertEquals(1, validatedResult.size());
        assertEquals(validated.getId(), validatedResult.get(0).getId());
    }

    @Test
    void findsAnnoncesByValidationStatus() {

        // Arrange
        User author = createUser(
                "Ada", "Lovelace", "ada@example.com"
        );

        User moderator = createUser(
                "Grace", "Hopper", "grace@example.com"
        );

        Annonce pending = createAnnonce(author.getId(), "Pending announcement");

        Annonce validated = createAnnonce(
                author.getId(), "Validated announcement"
        );

        validated.setValidationStatus(ValidationStatus.VALIDE);
        validated.setModerateurId(moderator.getId());
        validated.setModeratedAt(Instant.now().plusSeconds(5));

        annonceRepository.saveAndFlush(validated);

        // Act
        var result = annonceRepository.findByValidationStatus(
                ValidationStatus.VALIDE
        );

        // Assert
        // Le test tourne sur la vraie base (Replace.NONE), qui peut déjà contenir d'autres
        // annonces validées : on ne compte pas, on vérifie le contenu.
        List<UUID> ids = result.stream().map(Annonce::getId).toList();
        assertTrue(ids.contains(validated.getId()));
        assertFalse(ids.contains(pending.getId()));
        assertTrue(result.stream().allMatch(a -> a.getValidationStatus() == ValidationStatus.VALIDE));
    }

    @Test
    void savesAndReadsBackAnAnnonce() {

        // Arrange
        User savedAuthor = createUser(
                "Ada", "Lovelace", "ada@example.com"
        );

        UUID authorId = savedAuthor.getId();

        Annonce annonce = new Annonce(
                authorId,
                Categorie.EVENEMENT,
                "Title",
                "Content"
        );

        // Act
        Annonce saved = annonceRepository.saveAndFlush(annonce);
        UUID id = saved.getId();

        entityManager.clear();

        Annonce found = annonceRepository.findById(id).get();

        // Assert
        assertEquals(authorId, found.getAuteurId());
        assertEquals(Categorie.EVENEMENT, found.getCategorie());
        assertEquals("Title", found.getTitre());
        assertEquals("Content", found.getDescriptionLongue());
        assertEquals(0, found.getTemplateId());
    }

    @Test
    void rejectsAnAnnonceWithAnUnknownAuthor() {

        // Arrange
        UUID unknownAuthorId = UUID.randomUUID();

        Annonce annonce = new Annonce(
                unknownAuthorId,
                Categorie.EVENEMENT,
                "Title",
                "Content"
        );

        // Act + Assert
        assertViolates("fk_annonces_auteur",
                () -> annonceRepository.saveAndFlush(annonce));
    }

    @Test
    void rejectsAnAnnonceWithAnUnknownTemplate() {

        // Arrange
        User savedAuthor = createUser(
                "Ada", "Lovelace", "ada@example.com"
        );

        UUID authorId = savedAuthor.getId();

        Annonce annonce = new Annonce(
                authorId,
                Categorie.EVENEMENT,
                "Title",
                "Content"
        );

        annonce.setTemplateId(999);

        // Act + Assert
        assertViolates("fk_annonces_template",
                () -> annonceRepository.saveAndFlush(annonce));
    }

    @Test
    void rejectsSelfModeration() {

        // Arrange
        User savedAuthor = createUser(
                "Ada", "Lovelace", "ada@example.com"
        );

        UUID authorId = savedAuthor.getId();

        Annonce annonce = new Annonce(
                authorId,
                Categorie.EVENEMENT,
                "Title",
                "Content"
        );

        annonce.setModerateurId(authorId);
        annonce.setModeratedAt(Instant.now());
        annonce.setValidationStatus(ValidationStatus.VALIDE);

        // Act + Assert
        assertViolates("chk_annonces_no_self_moderation",
                () -> annonceRepository.saveAndFlush(annonce));
    }

    @Test
    void rejectsAValidatedStatusWithoutModerator() {

        // Arrange
        User savedAuthor = createUser(
                "Ada", "Lovelace", "ada@example.com"
        );

        UUID authorId = savedAuthor.getId();

        Annonce annonce = new Annonce(
                authorId,
                Categorie.EVENEMENT,
                "Title",
                "Content"
        );

        annonce.setValidationStatus(ValidationStatus.VALIDE);

        // Act + Assert
        assertViolates("chk_annonces_moderation_coherence",
                () -> annonceRepository.saveAndFlush(annonce));
    }

    @Test
    void rejectsAModerationDateBeforeCreation() {

        // Arrange
        User savedAuthor = createUser(
                "Ada", "Lovelace", "ada@example.com"
        );

        UUID authorId = savedAuthor.getId();

        User savedModerator = createUser(
                "Grace", "Hopper", "grace@example.com"
        );

        UUID moderatorId = savedModerator.getId();

        Annonce annonce = new Annonce(
                authorId,
                Categorie.EVENEMENT,
                "Title",
                "Content"
        );

        annonce.setModerateurId(moderatorId);
        annonce.setValidationStatus(ValidationStatus.VALIDE);
        annonce.setModeratedAt(Instant.now().minusSeconds(3600));

        // Act + Assert
        assertViolates("chk_annonces_moderated_after_creation",
                () -> annonceRepository.saveAndFlush(annonce));
    }

    @Test
    void rejectsAModeratorWithoutModerationDate() {

        // Arrange
        User savedAuthor = createUser(
                "Ada", "Lovelace", "ada@example.com"
        );

        UUID authorId = savedAuthor.getId();

        User savedModerator = createUser(
                "Grace", "Hopper", "grace@example.com"
        );

        UUID moderatorId = savedModerator.getId();

        Annonce annonce = new Annonce(
                authorId,
                Categorie.EVENEMENT,
                "Title",
                "Content"
        );

        annonce.setModerateurId(moderatorId);
        annonce.setValidationStatus(ValidationStatus.VALIDE);

        // Act + Assert
        assertViolates("chk_annonces_moderated_at_coherence",
                () -> annonceRepository.saveAndFlush(annonce));
    }

    @Test
    void rejectsAnExpirationDateBeforeCreation() {

        // Arrange
        User savedAuthor = createUser(
                "Ada", "Lovelace", "ada@example.com"
        );

        UUID authorId = savedAuthor.getId();

        Annonce annonce = new Annonce(
                authorId,
                Categorie.EVENEMENT,
                "Title",
                "Content"
        );

        annonce.setExpiresAt(Instant.now().minusSeconds(3600));

        // Act + Assert
        assertViolates("chk_annonces_dates",
                () -> annonceRepository.saveAndFlush(annonce));
    }
}
