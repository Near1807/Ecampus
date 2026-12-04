/** Ce que renvoie le back (model/ConversationModel.java). */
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

export async function fetchConversations(userId: string, signal?: AbortSignal): Promise<ConversationDto[]> {
  const res = await fetch(`/api/messagerie/users/${userId}/conversations`, { signal });
  if (!res.ok) throw new Error(`GET conversations → ${res.status}`);
  return (await res.json()) as ConversationDto[];
}

export async function fetchMessages(conversationId: string, signal?: AbortSignal): Promise<MessageDto[]> {
  const res = await fetch(`/api/messagerie/conversations/${conversationId}/messages`, { signal });
  if (!res.ok) throw new Error(`GET messages → ${res.status}`);
  return (await res.json()) as MessageDto[];
}
