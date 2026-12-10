package be.ecampus.ecampusbackend.repository;

import be.ecampus.ecampusbackend.model.Annonce;
import be.ecampus.ecampusbackend.common.ValidationStatus;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface AnnonceRepository extends JpaRepository<Annonce, UUID> {
    List<Annonce> findByValidationStatus(ValidationStatus validationStatus);

    /**
     * Annonces de ce statut encore affichables à cet instant : pas d'expiration, ou expiration
     * dans le futur. Les anciennes annonces sans date d'expiration restent visibles.
     */
    @Query("SELECT a FROM Annonce a WHERE a.validationStatus = :status "
            + "AND (a.expiresAt IS NULL OR a.expiresAt > :now)")
    List<Annonce> findNonExpirees(@Param("status") ValidationStatus status, @Param("now") Instant now);

    List<Annonce> findByAuteurId(UUID auteurId);

    List<Annonce> findByAuteurIdAndValidationStatus(
            UUID auteurId,
            ValidationStatus validationStatus
    );
}
