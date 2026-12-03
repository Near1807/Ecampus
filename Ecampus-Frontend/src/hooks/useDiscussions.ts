import { useEffect, useState } from 'react'
import { fetchConversations, fetchMessages, type ConversationDto, type MessageDto } from '../api/messagerie'
import { formatMessageTime } from '../utils/date'

/** One message of a discussion, ready to display. */
export interface ChatMessage {
  id: string
  own: boolean
  author: string
  time: string
  content: string
}

/** A discussion between the administrator and the author of an announcement, ready to display. */
export interface Discussion {
  id: string
  subject: string
  author: string
  lastTime: string
  messages: ChatMessage[]
}

/** Transforme une conversation du back en discussion affichable. */
function toDiscussion(conv: ConversationDto, messages: MessageDto[], myId: string): Discussion {
  // Le back ne donne ni nom, ni annonce liée : on affiche le rôle de l'autre personne.
  const other = conv.adminId === myId ? "Auteur de l'annonce" : 'Modérateur'
  const chat = messages.map((m) => ({
    id: m.id,
    own: m.auteurId === myId,
    author: m.auteurId === myId ? 'Vous' : other,
    time: formatMessageTime(m.createdAt),
    content: m.content,
  }))
  return {
    id: conv.id,
    subject: `Discussion avec : ${other}`,
    author: other,
    lastTime: chat.at(-1)?.time ?? formatMessageTime(conv.createdAt),
    messages: chat,
  }
}

/** Charge les conversations de l'utilisateur, avec leurs messages. */
export function useDiscussions(userId: string) {
  const [discussions, setDiscussions] = useState<Discussion[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const ctrl = new AbortController()
    fetchConversations(userId, ctrl.signal)
      .then((convs) =>
        // Les messages de chaque conversation, tous en parallèle (pour l'aperçu dans la liste).
        Promise.all(convs.map(async (c) => toDiscussion(c, await fetchMessages(c.id, ctrl.signal), userId))),
      )
      .then((data) => {
        if (!ctrl.signal.aborted) setDiscussions(data)
      })
      .catch((e: unknown) => {
        if (!ctrl.signal.aborted) setError(e instanceof Error ? e.message : 'Erreur inconnue')
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false)
      })
    return () => ctrl.abort()
  }, [userId])

  return { discussions, setDiscussions, loading, error }
}
