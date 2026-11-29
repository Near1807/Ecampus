package be.ecampus.ecampusbackend.controller;

import be.ecampus.ecampusbackend.model.Conversation;
import be.ecampus.ecampusbackend.model.Message;
import be.ecampus.ecampusbackend.service.MessagerieService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/messagerie")
public class MessagerieController {

    private final MessagerieService messagerieService;

    public MessagerieController(MessagerieService messagerieService) {
        this.messagerieService = messagerieService;
    }

    public record OuvrirConversationRequest(UUID adminId, String content) {
    }

    public record EnvoyerMessageRequest(UUID auteurId, String content) {
    }

    public record MarquerLusRequest(UUID lecteurId) {
    }

    @PostMapping("/annonces/{annonceId}/ouvrir")
    @ResponseStatus(HttpStatus.CREATED)
    public Conversation ouvrirConversation(@PathVariable UUID annonceId,
                                           @RequestBody OuvrirConversationRequest request) {
        return messagerieService.ouvrirConversationPourAnnonce(
                annonceId, request.adminId(), request.content()
        );
    }

    @GetMapping("/annonces/{annonceId}/messages")
    public List<Message> getMessagesParAnnonce(@PathVariable UUID annonceId) {
        return messagerieService.getMessagesParAnnonce(annonceId);
    }

    @GetMapping("/users/{userId}/conversations")
    public List<Conversation> getConversationsUtilisateur(@PathVariable UUID userId) {
        return messagerieService.getConversationsUtilisateur(userId);
    }

    @GetMapping("/conversations/{conversationId}/messages")
    public List<Message> getMessagesConversation(@PathVariable UUID conversationId) {
        return messagerieService.getMessagesConversation(conversationId);
    }

    @PostMapping("/conversations/{conversationId}/messages")
    @ResponseStatus(HttpStatus.CREATED)
    public Message envoyerMessage(@PathVariable UUID conversationId,
                                  @RequestBody EnvoyerMessageRequest request) {
        return messagerieService.envoyerMessage(
                conversationId, request.auteurId(), request.content()
        );
    }

    @PatchMapping("/conversations/{conversationId}/lire")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void marquerCommeLus(@PathVariable UUID conversationId,
                                @RequestBody MarquerLusRequest request) {
        messagerieService.marquerCommeLus(conversationId, request.lecteurId());
    }
}