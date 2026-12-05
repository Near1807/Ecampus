package be.ecampus.ecampusbackend.repository;

import static be.ecampus.ecampusbackend.repository.ConstraintAssertions.assertViolates;

import be.ecampus.ecampusbackend.model.Connexion;
import be.ecampus.ecampusbackend.common.ConnexionStatus;
import be.ecampus.ecampusbackend.model.User;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
public class ConnexionRepositoryTest {

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private ConnexionRepository connexionRepository;

    @Autowired
    private UserRepository userRepository;

    @Test
    void savesAndReadsBackAConnexion() {
        // Arrange
        User user = new User(
                "Ada",
                "Lovelace",
                "ada@example.com",
                "hash"
        );

        UUID userId = userRepository.saveAndFlush(user).getId();

        Connexion connexion = new Connexion(
                userId,
                ConnexionStatus.REUSSIE
        );

        // Act
        Connexion saved = connexionRepository.saveAndFlush(connexion);
        UUID id = saved.getId();

        entityManager.clear();

        Connexion found = connexionRepository.findById(id).get();

        // Assert
        assertEquals(userId, found.getUserId());
        assertEquals(ConnexionStatus.REUSSIE, found.getStatus());
        assertNotNull(found.getDateHeure());
    }

    @Test
    void returnsTheHistoryOfOneUserNewestFirst() {
        // Arrange
        UUID userId = userRepository.saveAndFlush(
                new User("Grace", "Hopper", "grace@example.com", "hash")).getId();
        UUID otherId = userRepository.saveAndFlush(
                new User("Alan", "Turing", "alan@example.com", "hash")).getId();

        Connexion ancienne = new Connexion(userId, ConnexionStatus.ECHOUEE);
        Connexion recente = new Connexion(userId, ConnexionStatus.REUSSIE);
        ReflectionTestUtils.setField(ancienne, "dateHeure", Instant.now().minus(Duration.ofHours(1)));
        connexionRepository.saveAll(List.of(ancienne, recente,
                new Connexion(otherId, ConnexionStatus.REUSSIE)));
        connexionRepository.flush();
        entityManager.clear();

        // Act
        Page<Connexion> page = connexionRepository.findByUserIdOrderByDateHeureDesc(
                userId, PageRequest.of(0, 10));

        // Assert
        assertEquals(2, page.getTotalElements());
        assertEquals(ConnexionStatus.REUSSIE, page.getContent().get(0).getStatus());
        assertEquals(ConnexionStatus.ECHOUEE, page.getContent().get(1).getStatus());
    }

    @Test
    void countsRecentFailuresAndFindsTheLastSuccess() {
        // Arrange
        UUID userId = userRepository.saveAndFlush(
                new User("Linus", "Torvalds", "linus@example.com", "hash")).getId();

        Connexion vieilEchec = new Connexion(userId, ConnexionStatus.ECHOUEE);
        ReflectionTestUtils.setField(vieilEchec, "dateHeure", Instant.now().minus(Duration.ofHours(2)));
        connexionRepository.saveAll(List.of(
                vieilEchec,
                new Connexion(userId, ConnexionStatus.ECHOUEE),
                new Connexion(userId, ConnexionStatus.ECHOUEE),
                new Connexion(userId, ConnexionStatus.REUSSIE)));
        connexionRepository.flush();

        // Act
        long echecs = connexionRepository.countByUserIdAndStatusAndDateHeureAfter(
                userId, ConnexionStatus.ECHOUEE, Instant.now().minus(Duration.ofMinutes(15)));
        Optional<Connexion> derniere = connexionRepository.findFirstByUserIdAndStatusOrderByDateHeureDesc(
                userId, ConnexionStatus.REUSSIE);

        // Assert
        assertEquals(2, echecs);
        assertTrue(derniere.isPresent());
    }

    @Test
    void rejectsAConnexionWithAnUnknownUser() {
        // Arrange
        Connexion connexion = new Connexion(
                UUID.randomUUID(),
                ConnexionStatus.REUSSIE
        );

        // Act + Assert
        assertViolates("fk_connexions_users",
                () -> connexionRepository.saveAndFlush(connexion));
    }
}
