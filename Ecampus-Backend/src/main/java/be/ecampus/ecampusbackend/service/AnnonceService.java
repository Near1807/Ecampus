package be.ecampus.ecampusbackend.service;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import be.ecampus.ecampusbackend.exception.ApiException;
import be.ecampus.ecampusbackend.model.Annonce;
import be.ecampus.ecampusbackend.model.User;
import be.ecampus.ecampusbackend.common.ValidationStatus;
import be.ecampus.ecampusbackend.repository.AnnonceRepository;

/**
 * Logique métier des annonces.
 *
 * - L'auteur est toujours l'utilisateur connecté, jamais une valeur envoyée par le client.
 * - Une annonce créée ou modifiée est EN_ATTENTE, sans modérateur : le client ne peut
 *   ni s'auto-valider ni écrire moderateur_id / moderated_at.
 * - Seul l'auteur modifie son annonce ; l'auteur ou un ADMIN/SUPERADMIN la supprime.
 * - La modération passe uniquement par valider / décliner, par un ADMIN/SUPERADMIN
 *   qui n'est pas l'auteur (conflit d'intérêts).
 */
@Service
public class AnnonceService {

    private final AnnonceRepository annonceRepository;
    private final UserService userService;

    public AnnonceService(
            AnnonceRepository annonceRepository,
            UserService userService) {
        this.annonceRepository = annonceRepository;
        this.userService = userService;
    }

    public List<Annonce> getAllAnnonces() {
        return annonceRepository.findAll();
    }

    public Annonce getAnnonceById(UUID id) {
        return annonceRepository.findById(id)
                .orElseThrow(() ->
                        ApiException.notFound("Annonce introuvable : " + id));
    }

    /**
     * Crée une annonce pour l'utilisateur connecté. On construit une nouvelle entité
     * plutôt que d'enregistrer celle du client : un id, un auteur, un statut ou une
     * date de création envoyés dans le JSON sont ignorés.
     */
    @Transactional
    public Annonce createAnnonce(Annonce request, Authentication authentication) {
        User author = userService.currentUser(authentication);

        Annonce annonce = new Annonce(
                author.getId(),
                request.getCategorie(),
                request.getTitre(),
                request.getDescriptionLongue());
        copyContent(request, annonce);

        return annonceRepository.save(annonce);
    }

    /**
     * Seul l'auteur modifie son annonce. Le contenu change, donc l'annonce
     * repasse en attente : une annonce validée ne peut pas être modifiée sans
     * être remodérée.
     */
    @Transactional
    public Annonce updateAnnonce(UUID id, Annonce request, Authentication authentication) {
        User actor = userService.currentUser(authentication);
        Annonce existing = getAnnonceById(id);

        if (!existing.getAuteurId().equals(actor.getId())) {
            throw ApiException.forbidden("Seul l'auteur peut modifier cette annonce");
        }

        existing.setCategorie(request.getCategorie());
        existing.setTitre(request.getTitre());
        existing.setDescriptionLongue(request.getDescriptionLongue());
        copyContent(request, existing);
        existing.resetModeration();

        return annonceRepository.save(existing);
    }

    @Transactional
    public void deleteAnnonce(UUID id, Authentication authentication) {
        User actor = userService.currentUser(authentication);
        Annonce annonce = getAnnonceById(id);

        if (!actor.isAdmin() && !annonce.getAuteurId().equals(actor.getId())) {
            throw ApiException.forbidden("Seul l'auteur ou un administrateur peut supprimer cette annonce");
        }

        annonceRepository.delete(annonce);
    }

    public List<Annonce> getAllValideAnnonces() {
        return annonceRepository.findByValidationStatus(ValidationStatus.VALIDE);
    }

    @Transactional
    public Annonce validerAnnonce(UUID id, Authentication authentication) {
        return moderate(id, authentication, ValidationStatus.VALIDE);
    }

    @Transactional
    public Annonce declinerAnnonce(UUID id, Authentication authentication) {
        return moderate(id, authentication, ValidationStatus.DECLINE);
    }

    public List<Annonce> getAnnoncesByAuteur(
            UUID auteurId,
            ValidationStatus status) {

        if (status == null) {
            return annonceRepository.findByAuteurId(auteurId);
        }

        return annonceRepository.findByAuteurIdAndValidationStatus(
                auteurId,
                status
        );
    }


    public List<Annonce> getAllPendingAnnonces(Authentication authentication) {
        checkAdmin(authentication);

        return annonceRepository.findByValidationStatus(
                ValidationStatus.EN_ATTENTE
        );
    }

    private Annonce moderate(UUID id, Authentication authentication, ValidationStatus decision) {
        User moderator = checkAdmin(authentication);
        Annonce annonce = getAnnonceById(id);

        if (annonce.getAuteurId().equals(moderator.getId())) {
            throw ApiException.forbidden("Un administrateur ne peut pas modérer sa propre annonce");
        }
        checkPending(annonce);

        annonce.setValidationStatus(decision);
        annonce.setModerateurId(moderator.getId());
        annonce.setModeratedAt(Instant.now());

        return annonceRepository.save(annonce);
    }

    /** Champs que l'auteur choisit librement (hors modération). */
    private static void copyContent(Annonce from, Annonce to) {
        to.setDescriptionCourte(from.getDescriptionCourte());
        to.setTemplateId(from.getTemplateId() != null ? from.getTemplateId() : 0);
        to.setExpiresAt(from.getExpiresAt());
        to.setEventDate(from.getEventDate());
        to.setDetails(from.getDetails());
        if (from.getNiveauPriorite() != null) {
            to.setNiveauPriorite(from.getNiveauPriorite());
        }
    }

    private User checkAdmin(Authentication authentication) {
        User moderator = userService.currentUser(authentication);

        if (!moderator.isAdmin()) {
            throw ApiException.forbidden(
                    "Seuls les administrateurs peuvent modérer les annonces");
        }

        return moderator;
    }

    private void checkPending(Annonce annonce) {
        if (annonce.getValidationStatus() != ValidationStatus.EN_ATTENTE) {
            throw ApiException.badRequest("Cette annonce a déjà été modérée");
        }
    }
}
