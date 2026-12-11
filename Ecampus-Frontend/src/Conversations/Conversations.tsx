import { useEffect, useState, type FormEvent } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { envoyerMessage, marquerCommeLus } from "../api/messagerie.ts";
import { ConversationItem } from "../components/ConversationItem.tsx";
import { ErrorMessage } from "../components/ErrorMessage.tsx";
import { IconButton } from "../components/IconButton.tsx";
import { Input } from "../components/Input.tsx";
import { MessageBubble } from "../components/MessageBubble.tsx";
import { Body, Label, Subtitle, Title } from "../components/Typography.tsx";
import {
  useDiscussions,
  type ChatMessage,
  type Discussion,
} from "../hooks/useDiscussions.ts";
import { formatMessageTime } from "../utils/date.ts";
import { matchesText } from "../utils/search.ts";

/**
 * Discussions page, administrator view: the list of discussions on one side, the open thread
 * and its input on the other.
 * The conversations and their messages of the logged-in user are read from the back-end
 * (/api/messagerie). Without a valid login, the user is sent to /login.
 * Sending a message saves it through the API.
 *
 * @returns The discussions page.
 */
export function Conversations() {
  const {
    discussions,
    setDiscussions,
    loading,
    error,
    notAuthenticated,
    meId,
  } = useDiscussions();
  const location = useLocation();
  // Si on arrive depuis l'administration, on ouvre directement la discussion demandée.
  const [selectedId, setSelectedId] = useState<string | null>(
    location.state?.conversationId ?? null,
  );
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [search, setSearch] = useState("");
  // Recherche dans le sujet, le nom de l'autre personne et le texte des messages.
  const visibles = discussions.filter((discussion) =>
    matchesText(search, discussion.subject, discussion.author, ...discussion.messages.map((m) => m.content)),
  );

  // À chaque ouverture d'une discussion, ses messages sont marqués comme lus côté back,
  // puis aussi à l'écran (la pastille « non lu » de cette discussion disparaît).
  useEffect(() => {
    if (selectedId === null || meId === null) return;
    marquerCommeLus(selectedId, meId)
      .then(() =>
        setDiscussions((current) =>
          current.map((discussion) =>
            discussion.id === selectedId
              ? {
                  ...discussion,
                  messages: discussion.messages.map((m) =>
                    m.own ? m : { ...m, seen: true },
                  ),
                }
              : discussion,
          ),
        ),
      )
      .catch(() => {
        // Pas grave si ça échoue : la discussion reste lisible, elle sera marquée la prochaine fois.
      });
  }, [selectedId, meId, setDiscussions]);

  // Après les hooks : React interdit d'appeler un hook après un return conditionnel.
  if (notAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const selected = discussions.find(
    (discussion) => discussion.id === selectedId,
  );
  // Mon dernier message lu par l'autre : c'est sous lui qu'on affiche « Vu ».
  const lastSeenId = selected?.messages.findLast((m) => m.own && m.seen)?.id;

  /** Nombre de messages de l'autre personne que je n'ai pas encore lus. */
  function unreadCount(discussion: Discussion): number {
    return discussion.messages.filter((m) => !m.own && !m.seen).length;
  }

  function updateSelected(change: (discussion: Discussion) => Discussion) {
    setDiscussions(
      discussions.map((discussion) =>
        discussion.id === selectedId ? change(discussion) : discussion,
      ),
    );
  }

  async function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.trim() === "" || selectedId === null || meId === null) {
      return;
    }
    setSending(true);
    setSendError("");
    try {
      // Le back enregistre le message et renvoie sa version officielle (id, date).
      const saved = await envoyerMessage(selectedId, meId, draft.trim());
      const time = formatMessageTime(saved.createdAt);
      const newMessage: ChatMessage = {
        id: saved.id,
        own: true,
        author: "Vous",
        time,
        content: saved.content,
        seen: false, // l'autre ne l'a pas encore lu
      };
      updateSelected((discussion) => ({
        ...discussion,
        lastTime: time,
        messages: [...discussion.messages, newMessage],
      }));
      setDraft("");
    } catch {
      setSendError("Le message n'a pas pu être envoyé. Réessaie plus tard.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex h-full overflow-hidden">
      <aside
        className={
          (selected ? "hidden md:flex" : "flex") +
          " w-full shrink-0 flex-col border-r border-foreground/10 md:w-[360px]"
        }
      >
        <div className="flex flex-col gap-5 p-6 pb-4">
          <Title>Discussions</Title>
          <Input
            label="Rechercher une discussion"
            type="search"
            icon="search"
            placeholder="Sujet, personne ou message…"
            value={search}
            onChange={setSearch}
          />
        </div>
        <div className="flex flex-1 flex-col gap-2 overflow-y-auto px-4 py-2">
          {loading && <Body color="muted">Chargement…</Body>}
          {error && (
            <Body color="muted">
              Impossible de charger les discussions ({error})
            </Body>
          )}
          {!loading && !error && discussions.length === 0 && (
            <Body color="muted">Aucune discussion.</Body>
          )}
          {!loading && !error && discussions.length > 0 && visibles.length === 0 && (
            <Body color="muted">Aucune discussion ne correspond à ta recherche.</Body>
          )}
          {visibles.map((discussion) => (
            <ConversationItem
              key={discussion.id}
              subject={discussion.subject}
              author={discussion.author}
              preview={discussion.messages.at(-1)?.content ?? ""}
              time={discussion.lastTime}
              // Pas de pastille sur la discussion ouverte : on est en train de la lire.
              unread={discussion.id === selectedId ? 0 : unreadCount(discussion)}
              selected={discussion.id === selectedId}
              onClick={() => setSelectedId(discussion.id)}
            />
          ))}
        </div>
      </aside>

      {selected ? (
        <main className="flex flex-1 flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-foreground/10 px-6 py-4 md:px-10">
            <div className="flex items-center gap-4">
              <div className="md:hidden">
                <IconButton
                  icon="arrow_back"
                  label="Retour aux discussions"
                  onClick={() => setSelectedId(null)}
                />
              </div>
              <div className="flex flex-col">
                <Subtitle>{selected.subject}</Subtitle>
                <Label color="muted">{selected.author}</Label>
              </div>
            </div>
          </div>

          <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-6 py-8 md:px-12">
            {selected.messages.map((message) => (
              <MessageBubble
                key={message.id}
                own={message.own}
                author={message.author}
                time={message.time}
                status={message.id === lastSeenId ? "Vu" : undefined}
              >
                {message.content}
              </MessageBubble>
            ))}
          </div>

          {sendError !== "" && (
            <div className="px-6 md:px-12">
              <ErrorMessage>{sendError}</ErrorMessage>
            </div>
          )}
          <form
            onSubmit={handleSend}
            className="flex items-center gap-3 border-t border-foreground/10 px-6 py-4 md:px-12"
          >
            <div className="flex-1">
              <Input
                label="Message"
                placeholder="Écrire un message..."
                value={draft}
                onChange={setDraft}
              />
            </div>
            <IconButton
              icon="arrow_upward"
              label="Envoyer"
              variant="primary"
              type="submit"
              disabled={sending}
            />
          </form>
        </main>
      ) : (
        <div className="hidden flex-1 items-center justify-center md:flex">
          <Body color="muted">Sélectionne une discussion pour l'afficher.</Body>
        </div>
      )}
    </div>
  );
}
