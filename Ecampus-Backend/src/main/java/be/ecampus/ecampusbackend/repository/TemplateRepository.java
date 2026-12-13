package be.ecampus.ecampusbackend.repository;

import java.util.List;

import be.ecampus.ecampusbackend.model.Template;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TemplateRepository extends JpaRepository<Template, Integer> {

    /** Les templates qu'une annonce peut utiliser, dans l'ordre des ids. */
    List<Template> findByActifTrueOrderByIdAsc();

    /** Vrai si ce template existe et est actif. */
    boolean existsByIdAndActifTrue(Integer id);
}
