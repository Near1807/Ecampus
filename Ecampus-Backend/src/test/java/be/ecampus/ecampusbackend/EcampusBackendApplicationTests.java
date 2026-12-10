package be.ecampus.ecampusbackend;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.TestPropertySource;

/**
 * Vérifie que l'application démarre.
 * Le secret JWT est fourni ici : sans lui, SecurityConfig refuse de démarrer, et le fichier .env
 * (à la racine du dépôt) n'est pas lu quand les tests sont lancés depuis Ecampus-Backend.
 */
@SpringBootTest
@TestPropertySource(properties = "ecampus.jwt.secret=" + EcampusBackendApplicationTests.SECRET)
class EcampusBackendApplicationTests {

    static final String SECRET = "secret-de-test-de-plus-de-32-octets-pour-hs256";

    @Test
    void contextLoads() {
    }

}
