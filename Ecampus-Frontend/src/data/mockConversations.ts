import type { ConversationDto, MessageDto } from "../api/messagerie";
import { DEV_USER_ID } from "../config/devUser";

/**
 * Discussions de démonstration. Utilisées tant que VITE_USE_MOCK !== 'false'.
 * Ces tableaux sont modifiés par ouvrirConversation (api/messagerie.ts) en mode mock :
 * une discussion ouverte depuis l'administration apparaît donc dans la page Conversations
 * (jusqu'au rechargement de la page).
 */
export const MOCK_CONVERSATIONS: ConversationDto[] = [
  {
    id: "mock-conv-demo",
    userId: "mock-auteur-demo",
    adminId: DEV_USER_ID,
    createdAt: "2026-11-20T10:00:00Z",
  },
];

export const MOCK_MESSAGES: MessageDto[] = [
  {
    id: "mock-msg-1",
    conversationId: "mock-conv-demo",
    auteurId: DEV_USER_ID,
    content: "Bonjour, peux-tu ajouter l'heure de l'événement dans ton annonce ?",
    createdAt: "2026-11-20T10:00:00Z",
    readAt: "2026-11-20T10:05:00Z",
  },
  {
    id: "mock-msg-2",
    conversationId: "mock-conv-demo",
    auteurId: "mock-auteur-demo",
    content: "Oui bien sûr, c'est fait !",
    createdAt: "2026-11-20T10:12:00Z",
    readAt: null,
  },
];
