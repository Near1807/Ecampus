package be.ecampus.ecampusbackend.service;

import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import be.ecampus.ecampusbackend.exception.ApiException;
import be.ecampus.ecampusbackend.model.Template;
import be.ecampus.ecampusbackend.repository.TemplateRepository;

/**
 * Templates d'affichage des annonces.
 * Le front sait dessiner chaque template (un composant par code) ; la base décide
 * lesquels sont autorisés (colonne actif).
 */
@Service
public class TemplateService {

    private final TemplateRepository templateRepository;

    public TemplateService(TemplateRepository templateRepository) {
        this.templateRepository = templateRepository;
    }

    /** Les templates actifs, proposés à la création d'une annonce. */
    @Transactional(readOnly = true)
    public List<Template> getTemplatesActifs() {
        return templateRepository.findByActifTrueOrderByIdAsc();
    }

    /** Refuse (400) un template inexistant ou désactivé. */
    @Transactional(readOnly = true)
    public void verifierActif(Integer templateId) {
        if (templateId == null || !templateRepository.existsByIdAndActifTrue(templateId)) {
            throw ApiException.badRequest("Template indisponible : " + templateId);
        }
    }
}
