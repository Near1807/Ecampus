package be.ecampus.ecampusbackend.controller;

import java.util.List;
import java.util.UUID;

import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import be.ecampus.ecampusbackend.model.User;
import be.ecampus.ecampusbackend.common.NiveauPriorite;
import be.ecampus.ecampusbackend.common.ValidationStatus;
import be.ecampus.ecampusbackend.service.UserService;


import be.ecampus.ecampusbackend.dto.AnnonceDtos.ContactAuteur;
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

    /** Toutes les annonces, tous statuts confondus (en attente, refusées...) : réservé aux admins. */
    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPERADMIN')")
    public List<Annonce> getAllAnnonces() {
        return annonceService.getAllAnnonces();
    }

    /** Une annonce validée est lisible par tous ; sinon seuls son auteur et les admins la voient. */
    @GetMapping("/{id}")
    public Annonce getAnnonceById(@PathVariable UUID id, Authentication authentication) {
        return annonceService.getAnnonceVisible(id, authentication);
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

    /** Corps de POST /{id}/supprimer : la raison envoyée à l'auteur. */
    public record SupprimerRequest(String motif) {
    }

    /** Suppression par un admin, avec un motif obligatoire envoyé à l'auteur dans la messagerie. */
    @PostMapping("/{id}/supprimer")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPERADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void supprimerParAdmin(
            @PathVariable UUID id,
            @RequestBody SupprimerRequest request,
            Authentication authentication) {
        annonceService.supprimerParAdmin(id, request.motif(), authentication);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteAnnonce(
            @PathVariable UUID id,
            Authentication authentication) {
        annonceService.deleteAnnonce(id, authentication);
    }

    /** Mail de l'auteur d'un objet trouvé ou à donner validé (connecté uniquement). */
    @GetMapping("/{id}/contact")
    @PreAuthorize("isAuthenticated()")
    public ContactAuteur getContactAuteur(@PathVariable UUID id) {
        return annonceService.getContactAuteur(id);
    }

    @GetMapping("/valide")
    public List<Annonce> getAllValideAnnonces() {
        return annonceService.getAllValideAnnonces();
    }

    /** Corps de PATCH /{id}/valider : l'importance choisie par l'admin. */
    public record ValiderRequest(NiveauPriorite niveauPriorite) {
    }

    @PatchMapping("/{id}/valider")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPERADMIN')")
    public Annonce validerAnnonce(
            @PathVariable UUID id,
            @RequestBody ValiderRequest request,
            Authentication authentication) {

        return annonceService.validerAnnonce(id, request.niveauPriorite(), authentication);
    }

    /** Change l'importance d'une annonce, quel que soit son statut (admin uniquement). */
    @PatchMapping("/{id}/priorite")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPERADMIN')")
    public Annonce changerPriorite(
            @PathVariable UUID id,
            @RequestBody ValiderRequest request,
            Authentication authentication) {

        return annonceService.changerPriorite(id, request.niveauPriorite(), authentication);
    }

    @PatchMapping("/{id}/decliner")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPERADMIN')")
    public Annonce declinerAnnonce(
            @PathVariable UUID id,
            Authentication authentication) {

        return annonceService.declinerAnnonce(id, authentication);
    }

    /** Remet une annonce validée ou refusée en attente (admin uniquement). */
    @PatchMapping("/{id}/remettre-en-attente")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPERADMIN')")
    public Annonce remettreEnAttente(@PathVariable UUID id, Authentication authentication) {
        return annonceService.remettreEnAttente(id, authentication);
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
