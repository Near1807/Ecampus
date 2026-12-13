package be.ecampus.ecampusbackend.service;

import java.time.Duration;
import java.time.Instant;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import be.ecampus.ecampusbackend.common.Categorie;
import be.ecampus.ecampusbackend.dto.AnnonceDtos.ContactAuteur;
import be.ecampus.ecampusbackend.exception.ApiException;
import be.ecampus.ecampusbackend.model.Annonce;
import be.ecampus.ecampusbackend.model.User;
import be.ecampus.ecampusbackend.common.NiveauPriorite;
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

    /** Durée d'affichage quand l'auteur ne choisit pas de date d'expiration. */
    static final Duration EXPIRATION_PAR_DEFAUT = Duration.ofDays(7);
    /** Durée d'affichage maximale : un an (366 jours, pour les années bissextiles et la fin de journée). */
    static final Duration EXPIRATION_MAX = Duration.ofDays(366);

    private final AnnonceRepository annonceRepository;
    private final UserService userService;
    private final TemplateService templateService;
    private final MessagerieService messagerieService;
    private final ImageService imageService;

    public AnnonceService(
            AnnonceRepository annonceRepository,
            UserService userService,
            TemplateService templateService,
            MessagerieService messagerieService,
            ImageService imageService) {
        this.annonceRepository = annonceRepository;
        this.userService = userService;
        this.templateService = templateService;
        this.messagerieService = messagerieService;
        this.imageService = imageService;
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
     * Une annonce pour GET /api/annonces/{id}. Validée : visible par tout utilisateur connecté.
     * En attente ou refusée : seulement par son auteur et les ADMIN/SUPERADMIN. Pour les autres,
     * on répond 404 comme si elle n'existait pas, pour ne pas révéler qu'elle existe.
     */
    public Annonce getAnnonceVisible(UUID id, Authentication authentication) {
        Annonce annonce = getAnnonceById(id);
        if (annonce.getValidationStatus() == ValidationStatus.VALIDE) {
            return annonce;
        }
        User actor = userService.currentUser(authentication);
        if (!actor.isAdmin() && !annonce.getAuteurId().equals(actor.getId())) {
            throw ApiException.notFound("Annonce introuvable : " + id);
        }
        return annonce;
    }

    /**
     * Crée une annonce pour l'utilisateur connecté. On construit une nouvelle entité
     * plutôt que d'enregistrer celle du client : un id, un auteur, un statut ou une
     * date de création envoyés dans le JSON sont ignorés.
     */
    @Transactional
    public Annonce createAnnonce(Annonce request, Authentication authentication) {
        User author = userService.currentUser(authentication);
        templateService.verifierActif(templateIdOf(request));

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
        templateService.verifierActif(templateIdOf(request));

        existing.setCategorie(request.getCategorie());
        existing.setTitre(request.getTitre());
        existing.setDescriptionLongue(request.getDescriptionLongue());
        copyContent(request, existing);
        existing.resetModeration();

        return annonceRepository.save(existing);
    }

    /**
     * Suppression par l'auteur lui-même. Un administrateur qui supprime l'annonce de quelqu'un
     * d'autre doit passer par supprimerParAdmin, qui oblige à justifier la suppression.
     */
    @Transactional
    public void deleteAnnonce(UUID id, Authentication authentication) {
        User actor = userService.currentUser(authentication);
        Annonce annonce = getAnnonceById(id);
        if (!annonce.getAuteurId().equals(actor.getId())) {
            throw ApiException.forbidden(
                    "Seul l'auteur peut supprimer cette annonce (un administrateur doit indiquer un motif)");
        }
        this.imageService.deleteAllByAnnonceId(id);
        annonceRepository.delete(annonce);
    }

    /**
     * Suppression par un ADMIN/SUPERADMIN, avec un motif obligatoire envoyé à l'auteur dans la
     * messagerie. Le message et la suppression sont dans la même transaction : si l'un échoue,
     * rien n'est enregistré.
     */
    @Transactional
    public void supprimerParAdmin(UUID id, String motif, Authentication authentication) {
        User admin = checkAdmin(authentication);
        if (motif == null || motif.isBlank()) {
            throw ApiException.badRequest("Le motif de la suppression est obligatoire");
        }
        Annonce annonce = getAnnonceById(id);
        if (annonce.getAuteurId().equals(admin.getId())) {
            throw ApiException.forbidden("Supprime ta propre annonce depuis « Mes annonces »");
        }

        messagerieService.ouvrirConversationPourAnnonce(
                id,
                admin.getId(),
                "Votre annonce « " + annonce.getTitre() + " » a été supprimée par la modération.\n"
                        + "Motif : " + motif.trim());

        // Suppression préalable des images (Storage + table images)
        imageService.deleteAllByAnnonceId(id);
        
        annonceRepository.delete(annonce);
    }

    /** Annonces du tableau : validées et pas encore expirées. */
    /** Catégories dont l'auteur peut être contacté par mail (« C'est à moi ! », « Ça m'intéresse ! »). */
    private static final Set<Categorie> CATEGORIES_CONTACTABLES =
            EnumSet.of(Categorie.OBJET_TROUVE, Categorie.OBJET_A_DONNER);

    /**
     * Prénom et mail de l'auteur, seulement pour un objet trouvé ou à donner validé :
     * on ne dévoile pas l'adresse des auteurs des autres annonces.
     */
    @Transactional(readOnly = true)
    public ContactAuteur getContactAuteur(UUID id) {
        Annonce annonce = getAnnonceById(id);
        if (!CATEGORIES_CONTACTABLES.contains(annonce.getCategorie())
                || annonce.getValidationStatus() != ValidationStatus.VALIDE) {
            throw ApiException.notFound("Aucun contact disponible pour cette annonce");
        }
        User auteur = userService.findUser(annonce.getAuteurId());
        return new ContactAuteur(auteur.getFirstname(), auteur.getMail());
    }

    public List<Annonce> getAllValideAnnonces() {
        return annonceRepository.findNonExpirees(ValidationStatus.VALIDE, Instant.now());
    }

    /**
     * Valide une annonce. L'admin choisit son importance à ce moment-là, et peut la changer
     * ensuite avec changerPriorite (l'auteur ne peut pas la choisir lui-même).
     */
    @Transactional
    public Annonce validerAnnonce(UUID id, NiveauPriorite niveauPriorite, Authentication authentication) {
        if (niveauPriorite == null) {
            throw ApiException.badRequest("Choisis un niveau d'importance pour valider l'annonce");
        }
        return moderate(id, authentication, ValidationStatus.VALIDE, niveauPriorite);
    }

    /** Change l'importance d'une annonce à tout moment, sans toucher à son statut de validation. */
    @Transactional
    public Annonce changerPriorite(UUID id, NiveauPriorite niveauPriorite, Authentication authentication) {
        if (niveauPriorite == null) {
            throw ApiException.badRequest("Choisis un niveau d'importance");
        }
        User admin = checkAdmin(authentication);
        Annonce annonce = getAnnonceById(id);
        // Même règle que la modération : un admin ne décide pas pour sa propre annonce.
        if (annonce.getAuteurId().equals(admin.getId())) {
            throw ApiException.forbidden("Un administrateur ne peut pas modifier l'importance de sa propre annonce");
        }
        annonce.setNiveauPriorite(niveauPriorite);
        return annonceRepository.save(annonce);
    }

    @Transactional
    public Annonce declinerAnnonce(UUID id, Authentication authentication) {
        // Une annonce refusée n'est pas affichée : son importance ne change pas.
        return moderate(id, authentication, ValidationStatus.DECLINE, null);
    }

    /**
     * Remet une annonce validée ou refusée en attente : elle disparaît du tableau
     * et repasse par la modération (l'importance sera choisie à nouveau).
     */
    @Transactional
    public Annonce remettreEnAttente(UUID id, Authentication authentication) {
        User admin = checkAdmin(authentication);
        Annonce annonce = getAnnonceById(id);
        if (annonce.getAuteurId().equals(admin.getId())) {
            throw ApiException.forbidden("Un administrateur ne peut pas modérer sa propre annonce");
        }
        if (annonce.getValidationStatus() == ValidationStatus.EN_ATTENTE) {
            throw ApiException.badRequest("Cette annonce est déjà en attente");
        }
        annonce.resetModeration();
        return annonceRepository.save(annonce);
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

    /** @param niveauPriorite importance à enregistrer, ou null pour ne pas la changer */
    private Annonce moderate(UUID id, Authentication authentication, ValidationStatus decision,
                             NiveauPriorite niveauPriorite) {
        User moderator = checkAdmin(authentication);
        Annonce annonce = getAnnonceById(id);

        if (annonce.getAuteurId().equals(moderator.getId())) {
            throw ApiException.forbidden("Un administrateur ne peut pas modérer sa propre annonce");
        }
        checkPending(annonce);

        annonce.setValidationStatus(decision);
        annonce.setModerateurId(moderator.getId());
        annonce.setModeratedAt(Instant.now());
        if (niveauPriorite != null) {
            annonce.setNiveauPriorite(niveauPriorite);
        }

        return annonceRepository.save(annonce);
    }

    /**
     * Date d'expiration demandée, vérifiée : dans le futur et au plus un an plus tard.
     * Sans date, l'annonce reste affichée une semaine.
     */
    private static Instant expirationOf(Annonce request) {
        Instant now = Instant.now();
        Instant expiresAt = request.getExpiresAt();
        if (expiresAt == null) {
            return now.plus(EXPIRATION_PAR_DEFAUT);
        }
        if (!expiresAt.isAfter(now)) {
            throw ApiException.badRequest("La date d'expiration doit être dans le futur");
        }
        if (expiresAt.isAfter(now.plus(EXPIRATION_MAX))) {
            throw ApiException.badRequest("Une annonce peut rester affichée au maximum un an");
        }
        return expiresAt;
    }

    /** Template demandé par le client, ou STANDARD (0) s'il n'en précise pas. */
    private static Integer templateIdOf(Annonce request) {
        return request.getTemplateId() != null ? request.getTemplateId() : 0;
    }

    /** Lien vérifié : vide devient null, sinon il doit commencer par http(s):// (même règle que la base). */
    private static String lienOf(Annonce request) {
        String lien = request.getLien();
        if (lien == null || lien.isBlank()) {
            return null;
        }
        lien = lien.trim();
        if (!lien.matches("(?i)^https?://\\S+$") || lien.length() > 2048) {
            throw ApiException.badRequest("Le lien doit commencer par http:// ou https://");
        }
        return lien;
    }

    /** Champs que l'auteur choisit librement (hors modération). */
    private static void copyContent(Annonce from, Annonce to) {
        to.setDescriptionCourte(from.getDescriptionCourte());
        to.setTemplateId(templateIdOf(from));
        to.setExpiresAt(expirationOf(from));
        to.setEventDate(from.getEventDate());
        to.setLien(lienOf(from));
        // niveauPriorite n'est pas copié : seul un admin la choisit, à la validation.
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
