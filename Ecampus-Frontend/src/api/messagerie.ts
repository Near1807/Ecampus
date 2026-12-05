
import { MOCK_CONVERSATIONS, MOCK_MESSAGES } from "../data/mockConversations";
import { USE_MOCK } from "../config/mock";

export interface ConversationDto {
  id: string;
  userId: string; // l'auteur de l'annonce
  adminId: string; // le modérateur
  createdAt: string;
}

/** Ce que renvoie le back (model/MessageModel.java). */
export interface MessageDto {
  id: string;
  conversationId: string;
  auteurId: string;
  content: string;
  createdAt: string;
  readAt: string | null;
}

// Routes protégées : authFetch ajoute le jeton (Authorization: Bearer ...).

export async function fetchConversations(userId: string, signal?: AbortSignal): Promise<ConversationDto[]> {
  if (USE_MOCK) return MOCK_CONVERSATIONS.filter((c) => c.userId === userId || c.adminId === userId);

  const res = await fetch(`/api/messagerie/users/${userId}/conversations`, { signal });
  if (!res.ok) throw new Error(`GET conversations → ${res.status}`);
  return (await res.json()) as ConversationDto[];
}

export async function fetchMessages(conversationId: string, signal?: AbortSignal): Promise<MessageDto[]> {
  if (USE_MOCK) return MOCK_MESSAGES.filter((m) => m.conversationId === conversationId);

  const res = await fetch(`/api/messagerie/conversations/${conversationId}/messages`, { signal });
  if (!res.ok) throw new Error(`GET messages → ${res.status}`);
  return (await res.json()) as MessageDto[];
}

/**
 * Ouvre (ou réutilise) la discussion avec l'auteur d'une annonce et y envoie un premier message.
 * Réservé aux admins (le back refuse sinon).
 */
export async function ouvrirConversation(annonceId: string, adminId: string, content: string): Promise<ConversationDto> {
  if (USE_MOCK) return ouvrirConversationMock(annonceId, adminId, content);

  const res = await fetch(`/api/messagerie/annonces/${annonceId}/ouvrir`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ adminId, content }),
  });
  if (!res.ok) throw new Error(`POST ouvrir conversation → ${res.status}`);
  return (await res.json()) as ConversationDto;
}

/** Imite le back : réutilise la discussion de l'annonce si elle existe, sinon la crée, puis ajoute le message. */
function ouvrirConversationMock(annonceId: string, adminId: string, content: string): ConversationDto {
  const now = new Date().toISOString();
  let conversation = MOCK_CONVERSATIONS.find((c) => c.id === `mock-conv-${annonceId}`);
  if (!conversation) {
    conversation = { id: `mock-conv-${annonceId}`, userId: `mock-auteur-${annonceId}`, adminId, createdAt: now };
    MOCK_CONVERSATIONS.push(conversation);
  }
  MOCK_MESSAGES.push({
    id: `mock-msg-${Date.now()}`,
    conversationId: conversation.id,
    auteurId: adminId,
    content,
    createdAt: now,
    readAt: null,
  });
  return conversation;
}
