import { authFetch } from "./auth";

/** Ce que renvoie le back (model/Conversation.java). */
export interface ConversationDto {
  id: string;
  userId: string; // l'auteur de l'annonce
  adminId: string; // le modérateur
  createdAt: string;
}

/** Ce que renvoie le back (model/Message.java). */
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
  const res = await authFetch(`/api/messagerie/users/${userId}/conversations`, { signal });
  if (!res.ok) throw new Error(`GET conversations → ${res.status}`);
  return (await res.json()) as ConversationDto[];
}

export async function fetchMessages(conversationId: string, signal?: AbortSignal): Promise<MessageDto[]> {
  const res = await authFetch(`/api/messagerie/conversations/${conversationId}/messages`, { signal });
  if (!res.ok) throw new Error(`GET messages → ${res.status}`);
  return (await res.json()) as MessageDto[];
}
