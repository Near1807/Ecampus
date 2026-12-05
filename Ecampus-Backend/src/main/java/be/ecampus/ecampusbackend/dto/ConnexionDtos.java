package be.ecampus.ecampusbackend.dto;

import java.time.Instant;
import java.util.UUID;

import be.ecampus.ecampusbackend.model.Connexion;
import be.ecampus.ecampusbackend.common.ConnexionStatus;

/**
 * Objets échangés par l'API pour l'historique des connexions.
 * L'entité Connexion n'est jamais renvoyée directement : le DTO fige le format JSON.
 * Pour une liste paginée, utiliser UserDtos.PageResponse&lt;ConnexionResponse&gt;.
 */
public final class ConnexionDtos {

    private ConnexionDtos() {
    }

    public record ConnexionResponse(
            UUID id,
            UUID userId,
            Instant dateHeure,
            ConnexionStatus status) {

        public static ConnexionResponse from(Connexion connexion) {
            return new ConnexionResponse(
                    connexion.getId(),
                    connexion.getUserId(),
                    connexion.getDateHeure(),
                    connexion.getStatus());
        }
    }
}
