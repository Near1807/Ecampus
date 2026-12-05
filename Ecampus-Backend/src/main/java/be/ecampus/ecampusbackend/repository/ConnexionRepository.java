package be.ecampus.ecampusbackend.repository;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import be.ecampus.ecampusbackend.model.Connexion;
import be.ecampus.ecampusbackend.common.ConnexionStatus;

/**
 * Accès à la table connexions.
 * Toutes les requêtes filtrent sur user_id et trient sur date_heure décroissante :
 * elles utilisent l'index idx_connexions_user_date (user_id, date_heure DESC).
 */
public interface ConnexionRepository extends JpaRepository<Connexion, UUID> {

    /** Historique d'un utilisateur, du plus récent au plus ancien. */
    Page<Connexion> findByUserIdOrderByDateHeureDesc(UUID userId, Pageable pageable);

    /** Dernier événement d'un statut donné (par exemple la dernière connexion réussie). */
    Optional<Connexion> findFirstByUserIdAndStatusOrderByDateHeureDesc(UUID userId, ConnexionStatus status);

    /**
     * Nombre d'événements d'un statut donné depuis une date.
     * Sert à limiter les tentatives : par exemple, le nombre d'ECHOUEE sur les 15 dernières minutes.
     */
    long countByUserIdAndStatusAndDateHeureAfter(UUID userId, ConnexionStatus status, Instant since);
}
