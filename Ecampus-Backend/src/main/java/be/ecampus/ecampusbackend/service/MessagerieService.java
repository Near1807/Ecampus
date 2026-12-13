package be.ecampus.ecampusbackend.service;

import be.ecampus.ecampusbackend.exception.ApiException;
import be.ecampus.ecampusbackend.model.Annonce;
import be.ecampus.ecampusbackend.model.Conversation;
import be.ecampus.ecampusbackend.model.Message;
import be.ecampus.ecampusbackend.model.User;
import be.ecampus.ecampusbackend.repository.AnnonceRepository;
import be.ecampus.ecampusbackend.repository.ConversationRepository;
import be.ecampus.ecampusbackend.repository.MessageRepository;
import be.ecampus.ecampusbackend.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
public class MessagerieService {

    private final ConversationRepository conversationRepository;
    private final MessageRepository messageRepository;
    private final AnnonceRepository annonceRepository;
    private final UserRepository userRepository;

    public MessagerieService(ConversationRepository conversationRepository,
                             MessageRepository messageRepository,
                             AnnonceRepository annonceRepository,
                             UserRepository userRepository) {
        this.conversationRepository = conversationRepository;
        this.messageRepository = messageRepository;
        this.annonceRepository = annonceRepository;
        this.userRepository = userRepository;
    }

    /** Accès à une conversation : ses deux participants, ou un ADMIN/SUPERADMIN. 404 si elle n'existe pas. */
    @Transactional(readOnly = true)
    public void verifierAccesConversation(UUID conversationId, User user) {
        Conversation conversation = conversationRepository.findById(conversationId)
                .orElseThrow(() -> ApiException.notFound("Conversation introuvable"));
        boolean participant = user.getId().equals(conversation.getUserId())
                || user.getId().equals(conversation.getAdminId());
        if (!participant && !user.isAdmin()) {
            throw ApiException.forbidden("Accès refusé");
        }
    }

    /** Accès aux messages d'une annonce : son auteur, ou un ADMIN/SUPERADMIN. 404 si elle n'existe pas. */
    @Transactional(readOnly = true)
    public void verifierAccesAnnonce(UUID annonceId, User user) {
        Annonce annonce = annonceRepository.findById(annonceId)
                .orElseThrow(() -> ApiException.notFound("Annonce introuvable"));
        if (!user.getId().equals(annonce.getAuteurId()) && !user.isAdmin()) {
            throw ApiException.forbidden("Accès refusé");
        }
    }

    @Transactional
    public Conversation ouvrirConversationPourAnnonce(UUID annonceId, UUID adminId, String premierMessage) {
        if (premierMessage == null || premierMessage.isBlank()) {
            throw ApiException.badRequest("Le premier message ne peut pas être vide");
        }

        Annonce annonce = annonceRepository.findById(annonceId)
                .orElseThrow(() -> ApiException.notFound("Annonce introuvable"));

        User admin = userRepository.findById(adminId)
                .orElseThrow(() -> ApiException.notFound("Administrateur introuvable"));

        if (!admin.isAdmin()) {
            throw ApiException.forbidden("Seul un administrateur peut ouvrir une discussion de modération");
        }

        if (annonce.getAuteurId().equals(adminId)) {
            throw ApiException.badRequest("Un administrateur ne peut pas modérer sa propre annonce");
        }

        // On ne touche pas à moderateur_id / moderated_at : ils ne sont remplis qu'au moment de
        // valider ou refuser (AnnonceService). Les remplir ici violerait chk_annonces_moderation_coherence.
        Conversation conversation = conversationRepository
                .findByUserIdAndAdminId(annonce.getAuteurId(), adminId)
                .orElseGet(() -> conversationRepository.save(
                        new Conversation(annonce.getAuteurId(), adminId)
                ));

        envoyerMessage(conversation.getId(), adminId, premierMessage);

        return conversation;
    }

    @Transactional
    public Message envoyerMessage(UUID conversationId, UUID auteurId, String content) {
        if (content == null || content.isBlank()) {
            throw ApiException.badRequest("Le contenu du message ne peut pas être vide");
        }
        if (!conversationRepository.existsById(conversationId)) {
            throw ApiException.notFound("Conversation introuvable");
        }
        if (!userRepository.existsById(auteurId)) {
            throw ApiException.notFound("Auteur introuvable");
        }

        Message message = new Message(conversationId, auteurId, content.trim());
        return messageRepository.save(message);
    }

    @Transactional(readOnly = true)
    public List<Message> getMessagesConversation(UUID conversationId) {
        return messageRepository.findByConversationIdOrderByCreatedAtAsc(conversationId);
    }

    @Transactional(readOnly = true)
    public List<Message> getMessagesParAnnonce(UUID annonceId) {
        Annonce annonce = annonceRepository.findById(annonceId)
                .orElseThrow(() -> ApiException.notFound("Annonce introuvable"));

        if (annonce.getModerateurId() == null) {
            return List.of();
        }

        return conversationRepository
                .findByUserIdAndAdminId(annonce.getAuteurId(), annonce.getModerateurId())
                .map(conv -> messageRepository.findByConversationIdOrderByCreatedAtAsc(conv.getId()))
                .orElse(List.of());
    }

    @Transactional(readOnly = true)
    public List<Conversation> getConversationsUtilisateur(UUID userId) {
        return conversationRepository.findByUserIdOrAdminIdOrderByCreatedAtDesc(userId, userId);
    }

    @Transactional
    public void marquerCommeLus(UUID conversationId, UUID lecteurId) {
        List<Message> messages = messageRepository.findByConversationIdOrderByCreatedAtAsc(conversationId);
        Instant now = Instant.now();

        for (Message message : messages) {
            if (!message.getAuteurId().equals(lecteurId) && message.getReadAt() == null) {
                message.setReadAt(now);
            }
        }

        messageRepository.saveAll(messages);
    }
}