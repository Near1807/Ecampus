package be.ecampus.ecampusbackend.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import be.ecampus.ecampusbackend.service.HealthService;
import be.ecampus.ecampusbackend.service.HealthService.HealthStatus;

/**
 * Point de contrôle public : l'API répond-elle, et la base aussi ?
 * 200 si tout va bien, 503 si la base est injoignable (voir HealthService).
 */
@RestController
@RequestMapping("/api/health")
public class HealthController {

    private final HealthService healthService;

    public HealthController(HealthService healthService){
        this.healthService = healthService;
    }

    @GetMapping
    public ResponseEntity<HealthStatus> health() {
        HealthStatus health = healthService.getHealth();
        HttpStatus code = HealthService.UP.equals(health.status()) ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE;
        return ResponseEntity.status(code).body(health);
    }
}
