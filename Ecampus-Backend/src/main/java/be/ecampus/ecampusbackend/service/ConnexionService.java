package be.ecampus.ecampusbackend.service;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.domain.Pageable;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import be.ecampus.ecampusbackend.dto.ConnexionDtos.ConnexionResponse;
import be.ecampus.ecampusbackend.dto.UserDtos.PageResponse;
import be.ecampus.ecampusbackend.exception.ApiException;
import be.ecampus.ecampusbackend.model.Connexion;
import be.ecampus.ecampusbackend.common.ConnexionStatus;
import be.ecampus.ecampusbackend.model.User;
import be.ecampus.ecampusbackend.repository.ConnexionRepository;
import be.ecampus.ecampusbackend.repository.UserRepository;

/**
 * Journal des connexions (table connexions).
 *
 * Écriture : appelée par le login, la vérification 2FA et la déconnexion.
 * Lecture  : l'utilisateur voit son propre historique ; un ADMIN/SUPERADMIN voit
 *            celui de n'importe quel compte (même règle que GET /api/users/{id}).
 */
@Service
@Transactional(readOnly = true)
public class ConnexionService {

    private final ConnexionRepository connexionRepository;
    private final UserRepository userRepository;
    private final UserService userService;

    public ConnexionService(ConnexionRepository connexionRepository,
                            UserRepository userRepository,
                            UserService userService) {
        this.connexionRepository = connexionRepository;
        this.userRepository = userRepository;
        this.userService = userService;
    }

    // ----------------------------------------------------------------
    // Écriture
    // ----------------------------------------------------------------

    /**
     * Ajoute une ligne au journal.
     *
     * REQUIRES_NEW : la ligne est validée dans sa propre transaction. Sinon, un échec
     * de login (exception levée ensuite dans un @Transactional appelant) annulerait
     * aussi l'écriture du statut ECHOUEE, et l'échec ne serait jamais journalisé.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void enregistrer(UUID userId, ConnexionStatus status) {
        connexionRepository.save(new Connexion(userId, status));
    }

    /**
     * Comme {@link #enregistrer}, mais à partir du mail saisi au login.
     * Un mail inconnu n'est pas journalisé : user_id est NOT NULL en base.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void enregistrerParMail(String mail, ConnexionStatus status) {
        if (mail == null || mail.isBlank()) {
            return;
        }
        userRepository.findByMailIgnoreCase(mail.trim())
                .ifPresent(user -> connexionRepository.save(new Connexion(user.getId(), status)));
    }

    // ----------------------------------------------------------------
    // Requêtes utilitaires (limitation des tentatives, affichage)
    // ----------------------------------------------------------------

    /** Nombre d'échecs de connexion d'un utilisateur sur la fenêtre donnée (par exemple 15 min). */
    public long nombreEchecsRecents(UUID userId, Duration fenetre) {
        return connexionRepository.countByUserIdAndStatusAndDateHeureAfter(
                userId, ConnexionStatus.ECHOUEE, Instant.now().minus(fenetre));
    }

    /** Date de la dernière connexion réussie, si elle existe. */
    public Optional<Instant> derniereConnexionReussie(UUID userId) {
        return connexionRepository
                .findFirstByUserIdAndStatusOrderByDateHeureDesc(userId, ConnexionStatus.REUSSIE)
                .map(Connexion::getDateHeure);
    }

    // ----------------------------------------------------------------
    // Consultation de l'historique (API)
    // ----------------------------------------------------------------

    /** Historique de l'utilisateur connecté. */
    public PageResponse<ConnexionResponse> historiqueMoi(Authentication authentication, Pageable pageable) {
        User me = userService.currentUser(authentication);
        return historique(me.getId(), pageable);
    }

    /** Historique d'un compte : soi-même, ou n'importe quel compte pour un ADMIN/SUPERADMIN. */
    public PageResponse<ConnexionResponse> historiqueUtilisateur(Authentication authentication,
                                                                 UUID userId,
                                                                 Pageable pageable) {
        User actor = userService.currentUser(authentication);
        if (!actor.isAdmin() && !actor.getId().equals(userId)) {
            throw ApiException.forbidden("Accès refusé");
        }
        if (!userRepository.existsById(userId)) {
            throw ApiException.notFound("Utilisateur introuvable");
        }
        return historique(userId, pageable);
    }

    private PageResponse<ConnexionResponse> historique(UUID userId, Pageable pageable) {
        return PageResponse.from(
                connexionRepository.findByUserIdOrderByDateHeureDesc(userId, pageable)
                        .map(ConnexionResponse::from));
    }
}
