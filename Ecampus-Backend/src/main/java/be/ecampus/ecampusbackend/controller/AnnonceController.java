package be.ecampus.ecampusbackend.controller;

import java.util.List;
import java.util.UUID;

import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import be.ecampus.ecampusbackend.model.User;
import be.ecampus.ecampusbackend.common.ValidationStatus;
import be.ecampus.ecampusbackend.service.UserService;


import be.ecampus.ecampusbackend.model.Annonce;
import be.ecampus.ecampusbackend.service.AnnonceService;

@RestController
@RequestMapping("/api/annonces")
public class AnnonceController {

    private final AnnonceService annonceService;
    private final UserService userService;

    public AnnonceController(AnnonceService annonceService, UserService userService) {
        this.annonceService = annonceService;
        this.userService = userService;
    }

    @GetMapping
    public List<Annonce> getAllAnnonces() {
        return annonceService.getAllAnnonces();
    }

    @GetMapping("/{id}")
    public Annonce getAnnonceById(@PathVariable UUID id) {
        return annonceService.getAnnonceById(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Annonce createAnnonce(
            @RequestBody Annonce annonce,
            Authentication authentication) {
        return annonceService.createAnnonce(annonce, authentication);
    }

    @PutMapping("/{id}")
    public Annonce updateAnnonce(
            @PathVariable UUID id,
            @RequestBody Annonce annonce,
            Authentication authentication) {
        return annonceService.updateAnnonce(id, annonce, authentication);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteAnnonce(
            @PathVariable UUID id,
            Authentication authentication) {
        annonceService.deleteAnnonce(id, authentication);
    }

    @GetMapping("/valide")
    public List<Annonce> getAllValideAnnonces() {
        return annonceService.getAllValideAnnonces();
    }

    @PatchMapping("/{id}/valider")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPERADMIN')")
    public Annonce validerAnnonce(
            @PathVariable UUID id,
            Authentication authentication) {

        return annonceService.validerAnnonce(id, authentication);
    }

    @PatchMapping("/{id}/decliner")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPERADMIN')")
    public Annonce declinerAnnonce(
            @PathVariable UUID id,
            Authentication authentication) {

        return annonceService.declinerAnnonce(id, authentication);
    }

    @GetMapping("/me")
    public List<Annonce> getMyAnnonces(
            @RequestParam(required = false) ValidationStatus status,
            Authentication authentication) {

        User user = userService.currentUser(authentication);

        return annonceService.getAnnoncesByAuteur(user.getId(), status);
    }

    @GetMapping("/en-attente")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPERADMIN')")
    public List<Annonce> getAllPendingAnnonces(
            Authentication authentication) {

        return annonceService.getAllPendingAnnonces(authentication);
    }
}
