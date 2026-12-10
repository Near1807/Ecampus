package be.ecampus.ecampusbackend.model;

import be.ecampus.ecampusbackend.common.Categorie;
import be.ecampus.ecampusbackend.common.NiveauPriorite;
import be.ecampus.ecampusbackend.common.ValidationStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

/** An announcement written by a user and moderated by an administrator. */
@Entity
@Table(name = "annonces")
public class Annonce {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "auteur_id", nullable = false)
    private UUID auteurId;

    // Null as long as nobody has processed the announcement.
    @Column(name = "moderateur_id")
    private UUID moderateurId;

    // Filled together with moderateurId (CHECK in the database).
    @Column(name = "moderated_at")
    private Instant moderatedAt;

    // Must be set explicitly: the SQL DEFAULT 0 only applies when the column is
    // left out of the INSERT, and JPA sends every column (a null is rejected).
    @Column(name = "template_id", nullable = false)
    private Integer templateId = 0;

    @Enumerated(EnumType.STRING)
    @Column(name = "categorie", nullable = false, length = 50)
    private Categorie categorie;

    @Column(name = "titre", nullable = false, length = 255)
    private String titre;

    @Column(name = "description_courte")
    private String descriptionCourte;

    @Column(name = "description_longue", nullable = false)
    private String descriptionLongue;

    @Enumerated(EnumType.STRING)
    @Column(name = "niveau_priorite", nullable = false, length = 20)
    private NiveauPriorite niveauPriorite = NiveauPriorite.STANDARD;

    @Enumerated(EnumType.STRING)
    @Column(name = "validation_status", nullable = false, length = 20)
    private ValidationStatus validationStatus = ValidationStatus.EN_ATTENTE;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "expires_at")
    private Instant expiresAt;

    // Optional: the date of the event itself, for announcements that have one.
    @Column(name = "event_date")
    private Instant eventDate;

    // Display fields of the templates (place, shown date, link, programme...), stored as JSONB.
    // Optional: the front-end derives a default display when it is missing.
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "details", columnDefinition = "jsonb")
    private Map<String, Object> details;

    protected Annonce() {
    }

    /**
     * Creates a pending announcement with the standard template and priority.
     *
     * @param auteurId          id of the author
     * @param categorie         category of the announcement
     * @param titre             title
     * @param descriptionLongue full description
     */
    public Annonce(UUID auteurId, Categorie categorie, String titre, String descriptionLongue) {
        this.auteurId = auteurId;
        this.categorie = categorie;
        this.titre = titre;
        this.descriptionLongue = descriptionLongue;
    }

    public UUID getId() {
        return id;
    }

    public UUID getAuteurId() {
        return auteurId;
    }

    public UUID getModerateurId() {
        return moderateurId;
    }
    public void setModerateurId(UUID moderateurId) {this.moderateurId = moderateurId;}

    public Instant getModeratedAt() {
        return moderatedAt;
    }
    public void setModeratedAt(Instant moderatedAt) {this.moderatedAt = moderatedAt;}

    public Integer getTemplateId() {
        return templateId;
    }
    public void setTemplateId(Integer templateId) {this.templateId = templateId;}

    public Categorie getCategorie() {
        return categorie;
    }

    public String getTitre() {
        return titre;
    }

    public String getDescriptionCourte() {
        return descriptionCourte;
    }
    public void setDescriptionCourte(String descriptionCourte) {this.descriptionCourte = descriptionCourte;}

    public String getDescriptionLongue() {
        return descriptionLongue;
    }

    public NiveauPriorite getNiveauPriorite() {
        return niveauPriorite;
    }
    public void setNiveauPriorite(NiveauPriorite niveauPriorite) {this.niveauPriorite = niveauPriorite;}

    public ValidationStatus getValidationStatus() {
        return validationStatus;
    }
    public void setValidationStatus(ValidationStatus validationStatus) {this.validationStatus = validationStatus;}

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }
    public void setExpiresAt(Instant expiresAt) {this.expiresAt = expiresAt;}

    public Instant getEventDate() {
        return eventDate;
    }
    public void setEventDate(Instant eventDate) {this.eventDate = eventDate;}

    public Map<String, Object> getDetails() {
        return details;
    }
    public void setDetails(Map<String, Object> details) {this.details = details;}

    public void setCategorie(Categorie categorie) {this.categorie = categorie;}
    public void setTitre(String titre) {this.titre = titre;}
    public void setDescriptionLongue(String descriptionLongue) {this.descriptionLongue = descriptionLongue;}

    /** Back to pending: no moderator, no moderation date (consistent with the CHECKs). */
    public void resetModeration() {
        this.validationStatus = ValidationStatus.EN_ATTENTE;
        this.moderateurId = null;
        this.moderatedAt = null;
    }
}