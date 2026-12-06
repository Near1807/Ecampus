package be.ecampus.ecampusbackend.controller;

import be.ecampus.ecampusbackend.exception.ApiException;
import be.ecampus.ecampusbackend.model.Conversation;
import be.ecampus.ecampusbackend.model.Message;
import be.ecampus.ecampusbackend.model.User;
import be.ecampus.ecampusbackend.service.MessagerieService;
import be.ecampus.ecampusbackend.service.UserService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/**
 * Routes /api/messagerie : réservées aux utilisateurs connectés (jeton JWT).
 *
 * Les identifiants envoyés par le client (adminId, auteurId, lecteurId, userId) doivent
 * être ceux de l'utilisateur connecté : personne ne peut agir au nom d'un autre.
 * Une conversation n'est accessible qu'à ses participants et aux ADMIN/SUPERADMIN.
 */
@RestController
@RequestMapping("/api/messagerie")
public class MessagerieController {

    private final MessagerieService messagerieService;
    private final UserService userService;

    public MessagerieController(MessagerieService messagerieService, UserService userService) {
        this.messagerieService = messagerieService;
        this.userService = userService;
    }

    public record OuvrirConversationRequest(UUID adminId, String content) {
    }

    public record EnvoyerMessageRequest(UUID auteurId, String content) {
    }

    public record MarquerLusRequest(UUID lecteurId) {
    }

    @PostMapping("/annonces/{annonceId}/ouvrir")
    @ResponseStatus(HttpStatus.CREATED)
    public Conversation ouvrirConversation(Authentication authentication,
                                           @PathVariable UUID annonceId,
                                           @RequestBody OuvrirConversationRequest request) {
        User me = userService.currentUser(authentication);
        exigerSoiMeme(me, request.adminId());
        return messagerieService.ouvrirConversationPourAnnonce(
                annonceId, request.adminId(), request.content()
        );
    }

    @GetMapping("/annonces/{annonceId}/messages")
    public List<Message> getMessagesParAnnonce(Authentication authentication,
                                               @PathVariable UUID annonceId) {
        User me = userService.currentUser(authentication);
        messagerieService.verifierAccesAnnonce(annonceId, me);
        return messagerieService.getMessagesParAnnonce(annonceId);
    }

    @GetMapping("/users/{userId}/conversations")
    public List<Conversation> getConversationsUtilisateur(Authentication authentication,
                                                          @PathVariable UUID userId) {
        User me = userService.currentUser(authentication);
        if (!me.isAdmin()) {
            exigerSoiMeme(me, userId);
        }
        return messagerieService.getConversationsUtilisateur(userId);
    }

    @GetMapping("/conversations/{conversationId}/messages")
    public List<Message> getMessagesConversation(Authentication authentication,
                                                 @PathVariable UUID conversationId) {
        User me = userService.currentUser(authentication);
        messagerieService.verifierAccesConversation(conversationId, me);
        return messagerieService.getMessagesConversation(conversationId);
    }

    @PostMapping("/conversations/{conversationId}/messages")
    @ResponseStatus(HttpStatus.CREATED)
    public Message envoyerMessage(Authentication authentication,
                                  @PathVariable UUID conversationId,
                                  @RequestBody EnvoyerMessageRequest request) {
        User me = userService.currentUser(authentication);
        exigerSoiMeme(me, request.auteurId());
        messagerieService.verifierAccesConversation(conversationId, me);
        return messagerieService.envoyerMessage(
                conversationId, request.auteurId(), request.content()
        );
    }

    @PatchMapping("/conversations/{conversationId}/lire")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void marquerCommeLus(Authentication authentication,
                                @PathVariable UUID conversationId,
                                @RequestBody MarquerLusRequest request) {
        User me = userService.currentUser(authentication);
        exigerSoiMeme(me, request.lecteurId());
        messagerieService.verifierAccesConversation(conversationId, me);
        messagerieService.marquerCommeLus(conversationId, request.lecteurId());
    }

    /** Refuse (403) si l'identifiant envoyé n'est pas celui de l'utilisateur connecté. */
    private static void exigerSoiMeme(User me, UUID id) {
        if (!me.getId().equals(id)) {
            throw ApiException.forbidden("Vous ne pouvez agir qu'en votre propre nom");
        }
    }
}
