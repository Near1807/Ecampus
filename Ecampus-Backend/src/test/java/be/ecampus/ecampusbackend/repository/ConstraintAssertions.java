package be.ecampus.ecampusbackend.repository;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.function.Executable;
import org.springframework.dao.DataIntegrityViolationException;

/** Assertions for database constraints (CHECK, FK, UNIQUE) refused by PostgreSQL. */
final class ConstraintAssertions {

    private ConstraintAssertions() {
    }

    /**
     * Fails unless the call is refused by the database AND the refusal comes from the
     * expected constraint (so that another rule blocking the write does not pass the test).
     */
    static void assertViolates(String constraintName, Executable call) {
        DataIntegrityViolationException exception =
                assertThrows(DataIntegrityViolationException.class, call,
                        "The database should refuse this write (" + constraintName + ")");
        String message = exception.getMostSpecificCause().getMessage();
        assertTrue(message != null && message.contains(constraintName),
                () -> "Expected a violation of " + constraintName + " but got: " + message);
    }
}
