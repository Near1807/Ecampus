package be.ecampus.ecampusbackend.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import be.ecampus.ecampusbackend.common.ConnexionStatus;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/**
 * Table CONNEXIONS : journal d'audit des connexions d'un utilisateur.
 * Ce n'est PAS un stockage de session (l'API est stateless, elle utilise un JWT).
 *
 * Une ligne est écrite :
 * - REUSSIE    : quand l'utilisateur reçoit son jeton d'accès
 *                (mot de passe correct sans 2FA, ou code 2FA validé) ;
 * - ECHOUEE    : quand le mot de passe ou le code 2FA est faux, pour un compte existant
 *                (user_id est NOT NULL : un mail inconnu n'est pas journalisé) ;
 * - DECONNECTE : quand l'utilisateur se déconnecte volontairement.
 *
 * Une ligne est immuable : on ne la modifie jamais, on en ajoute une nouvelle.
 * Le schéma SQL (migration initiale) fait foi : id, user_id, date_heure, status.
 */
@Entity
@Table(name = "connexions")
public class Connexion {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    // Simple identifiant (et non @ManyToOne User), comme pour Message et Annonce.
    // La clé étrangère fk_connexions_users garantit que l'utilisateur existe.
    @Column(name = "user_id", nullable = false, updatable = false)
    private UUID userId;

    @Column(name = "date_heure", nullable = false, updatable = false)
    private Instant dateHeure;

    // Les valeurs doivent correspondre à la contrainte chk_connexions_status.
    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, updatable = false, length = 20)
    private ConnexionStatus status;

    protected Connexion() {
    }

    /**
     * Enregistre un événement de connexion qui a lieu maintenant.
     *
     * @param userId id de l'utilisateur concerné
     * @param status résultat de l'événement
     */
    public Connexion(UUID userId, ConnexionStatus status) {
        this.userId = Objects.requireNonNull(userId, "userId");
        this.status = Objects.requireNonNull(status, "status");
        this.dateHeure = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public Instant getDateHeure() {
        return dateHeure;
    }

    public ConnexionStatus getStatus() {
        return status;
    }
}