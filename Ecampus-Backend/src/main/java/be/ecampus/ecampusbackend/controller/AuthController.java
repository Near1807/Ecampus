package be.ecampus.ecampusbackend.controller;

import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import be.ecampus.ecampusbackend.dto.AuthDtos.LoginRequest;
import be.ecampus.ecampusbackend.dto.AuthDtos.LoginResponse;
import be.ecampus.ecampusbackend.dto.AuthDtos.VerifyRequest;
import be.ecampus.ecampusbackend.service.AuthService;
import jakarta.validation.Valid;

/**
 * Routes /api/auth (publiques). Les codes de réponse sont décrits dans AuthService.
 *
 * | Méthode | Route                 | Corps                         |
 * |---------|-----------------------|-------------------------------|
 * | POST    | /api/auth/login       | { mail, password }            |
 * | POST    | /api/auth/2fa/verify  | { challengeToken, code }      |
 *
 * Le jeton d'accès reçu s'envoie ensuite dans l'en-tête "Authorization: Bearer <jeton>".
 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    public LoginResponse login(@Valid @RequestBody LoginRequest request) {
        return authService.login(request);
    }

    @PostMapping("/2fa/verify")
    public LoginResponse verify(@Valid @RequestBody VerifyRequest request) {
        return authService.verify(request);
    }
}
