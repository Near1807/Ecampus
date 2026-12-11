package be.ecampus.ecampusbackend.dto;

public final class AnnonceDtos {

    private AnnonceDtos() {
    }

    /**
     * Ce que reçoit la personne qui réclame un objet trouvé (ou veut un objet à donner) :
     * de quoi écrire à l'auteur de l'annonce.
     */
    public record ContactAuteur(String prenom, String mail) {
    }
}
