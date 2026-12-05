package be.ecampus.ecampusbackend.controller;

import java.util.UUID;

import org.springframework.data.domain.PageRequest;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import be.ecampus.ecampusbackend.dto.ConnexionDtos.ConnexionResponse;
import be.ecampus.ecampusbackend.dto.UserDtos.PageResponse;
import be.ecampus.ecampusbackend.service.ConnexionService;

/**
 * Historique des connexions (lecture seule : les lignes sont écrites par le login).
 *
 * | Méthode | Route                         | Accès                        |
 * |---------|-------------------------------|------------------------------|
 * | GET     | /api/users/me/connexions      | connecté                     |
 * | GET     | /api/users/{id}/connexions    | soi-même, ADMIN, SUPERADMIN  |
 *
 * Le tri (date_heure décroissante) est imposé par le repository.
 */
@RestController
@RequestMapping("/api/users")
public class ConnexionController {

    private static final int MAX_PAGE_SIZE = 100;

    private final ConnexionService connexionService;

    public ConnexionController(ConnexionService connexionService) {
        this.connexionService = connexionService;
    }

    @GetMapping("/me/connexions")
    public PageResponse<ConnexionResponse> mesConnexions(Authentication authentication,
                                                         @RequestParam(defaultValue = "0") int page,
                                                         @RequestParam(defaultValue = "20") int size) {
        return connexionService.historiqueMoi(authentication, pageRequest(page, size));
    }

    @GetMapping("/{id}/connexions")
    public PageResponse<ConnexionResponse> connexionsUtilisateur(Authentication authentication,
                                                                 @PathVariable UUID id,
                                                                 @RequestParam(defaultValue = "0") int page,
                                                                 @RequestParam(defaultValue = "20") int size) {
        return connexionService.historiqueUtilisateur(authentication, id, pageRequest(page, size));
    }

    private static PageRequest pageRequest(int page, int size) {
        return PageRequest.of(Math.max(page, 0), Math.clamp(size, 1, MAX_PAGE_SIZE));
    }
}
