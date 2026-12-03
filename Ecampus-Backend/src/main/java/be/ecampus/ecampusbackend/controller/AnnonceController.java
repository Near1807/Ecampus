package be.ecampus.ecampusbackend.controller;

import java.util.List;
import java.util.UUID;

import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;


import be.ecampus.ecampusbackend.model.Annonce;
import be.ecampus.ecampusbackend.service.AnnonceService;

@RestController
@RequestMapping("/api/annonces")
public class AnnonceController {

    private final AnnonceService annonceService;

    public AnnonceController(AnnonceService annonceService) {
        this.annonceService = annonceService;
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
}
