package be.ecampus.ecampusbackend.repository;

import be.ecampus.ecampusbackend.model.Annonce;
import be.ecampus.ecampusbackend.common.ValidationStatus;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface AnnonceRepository extends JpaRepository<Annonce, UUID> {
    List<Annonce> findByValidationStatus(ValidationStatus validationStatus);

    List<Annonce> findByAuteurId(UUID auteurId);

    List<Annonce> findByAuteurIdAndValidationStatus(
            UUID auteurId,
            ValidationStatus validationStatus
    );
}
