package be.ecampus.ecampusbackend.controller;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import be.ecampus.ecampusbackend.model.Template;
import be.ecampus.ecampusbackend.service.TemplateService;

/** Routes /api/templates : réservées aux utilisateurs connectés (jeton JWT). */
@RestController
@RequestMapping("/api/templates")
public class TemplateController {

    private final TemplateService templateService;

    public TemplateController(TemplateService templateService) {
        this.templateService = templateService;
    }

    /** Les templates actifs (id, code, nom), pour le formulaire de création d'annonce. */
    @GetMapping
    public List<Template> getTemplatesActifs() {
        return templateService.getTemplatesActifs();
    }
}
