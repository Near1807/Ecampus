package be.ecampus.ecampusbackend.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * État de l'API, renvoyé par GET /api/health.
 *
 * En production, cette route est appelée toutes les 10 minutes par la surveillance
 * (UptimeRobot, cron-job.org). Elle fait une vraie petite requête sur une table : c'est cette
 * activité qui empêche Supabase gratuit de mettre la base en pause (un simple « SELECT 1 »
 * risque de ne pas compter). Si la base ne répond pas, l'état est DOWN et le contrôleur
 * renvoie 503, ce qui déclenche l'alerte e-mail de la surveillance.
 */
@Service
public class HealthService {

    public static final String UP = "UP";
    public static final String DOWN = "DOWN";

    /** Requête légère sur une petite table (quelques templates). */
    static final String DATABASE_CHECK = "SELECT count(*) FROM templates";

    private static final Logger log = LoggerFactory.getLogger(HealthService.class);

    private final JdbcTemplate jdbcTemplate;
    private final String version;

    /**
     * @param version commit Git de l'image déployée (variable ECAMPUS_VERSION, ajoutée par le
     *                pipeline CD au build de l'image). Le CD s'en sert pour savoir quand Render
     *                sert la nouvelle version. Vaut "dev" en local.
     */
    public HealthService(JdbcTemplate jdbcTemplate,
                         @Value("${ECAMPUS_VERSION:dev}") String version) {
        this.jdbcTemplate = jdbcTemplate;
        this.version = version;
    }

    /** Réponse de GET /api/health. status vaut UP seulement si la base répond. */
    public record HealthStatus(String status, String database, String version) {
    }

    public HealthStatus getHealth() {
        try {
            jdbcTemplate.queryForObject(DATABASE_CHECK, Long.class);
            return new HealthStatus(UP, UP, version);
        } catch (DataAccessException e) {
            log.warn("Health : la base ne répond pas ({})", e.getMessage());
            return new HealthStatus(DOWN, DOWN, version);
        }
    }
}
