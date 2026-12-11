package be.ecampus.ecampusbackend.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.CannotGetJdbcConnectionException;
import org.springframework.jdbc.core.JdbcTemplate;

import be.ecampus.ecampusbackend.service.HealthService.HealthStatus;

@ExtendWith(MockitoExtension.class)
class HealthServiceTest {

    @Mock
    private JdbcTemplate jdbcTemplate;

    private HealthService healthService;

    @BeforeEach
    void setUp() {
        healthService = new HealthService(jdbcTemplate, "abc123");
    }

    @Test
    void isUpWhenTheDatabaseAnswers() {
        when(jdbcTemplate.queryForObject(HealthService.DATABASE_CHECK, Long.class)).thenReturn(4L);

        assertEquals(new HealthStatus("UP", "UP", "abc123"), healthService.getHealth());
    }

    @Test
    void isDownWhenTheDatabaseIsUnreachable() {
        when(jdbcTemplate.queryForObject(HealthService.DATABASE_CHECK, Long.class))
                .thenThrow(new CannotGetJdbcConnectionException("Connection refused"));

        assertEquals(new HealthStatus("DOWN", "DOWN", "abc123"), healthService.getHealth());
    }
}
