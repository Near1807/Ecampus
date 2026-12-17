package be.ecampus.ecampusbackend.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;

/**
 * Vérifie que les comptes de test de supabase/seed.sql permettent vraiment de se connecter.
 *
 * L'encodeur du backend est « délégant » : un hash sans préfixe {bcrypt} est refusé
 * (IllegalArgumentException au login). Ce test lit le seed et contrôle chaque hash
 * avec le même encodeur que l'application.
 */
class SeedAccountsTest {

    /** Mot de passe commun des comptes du seed, documenté dans le README (« Comptes de test »). */
    private static final String SEED_PASSWORD = "EcampusDev2026";

    /** Chemin du seed depuis le dossier Ecampus-Backend (répertoire courant de Maven). */
    private static final Path SEED = Path.of("..", "supabase", "seed.sql");

    private static final Pattern PASSWORD_HASH = Pattern.compile("'(\\{[a-z0-9]+\\}[^']+|\\$2[aby]\\$[^']+)'");

    private final PasswordEncoder encoder = new SecurityConfig().passwordEncoder();

    @Test
    void chaqueCompteDuSeedAccepteLeMotDePasseDocumente() throws IOException {
        List<String> hashes = hashesDuSeed();

        assertEquals(5, hashes.size(), "le seed doit créer 5 comptes");
        for (String hash : hashes) {
            assertTrue(hash.startsWith("{bcrypt}"), "hash sans préfixe {bcrypt} : " + hash);
            assertTrue(encoder.matches(SEED_PASSWORD, hash), "le mot de passe du seed ne correspond pas à " + hash);
        }
    }

    private static List<String> hashesDuSeed() throws IOException {
        Matcher matcher = PASSWORD_HASH.matcher(Files.readString(SEED));
        List<String> hashes = new ArrayList<>();
        while (matcher.find()) {
            hashes.add(matcher.group(1));
        }
        return hashes;
    }
}
