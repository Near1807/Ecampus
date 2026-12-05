import { useState, type FormEvent } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { ConversationItem } from "../components/ConversationItem.tsx";
import { IconButton } from "../components/IconButton.tsx";
import { Input } from "../components/Input.tsx";
import { MessageBubble } from "../components/MessageBubble.tsx";
import { Body, Label, Subtitle, Title } from "../components/Typography.tsx";
import { useDiscussions, type ChatMessage, type Discussion } from "../hooks/useDiscussions.ts";

/**
 * Discussions page, administrator view: the list of discussions on one side, the open thread
 * and its input on the other.
 * The conversations and their messages of the logged-in user are read from the back-end
 * (/api/messagerie). Without a valid login, the user is sent to /login.
 * Sending a message is still local only.
 *
 * @returns The discussions page.
 */
export function Conversations() {
    const { discussions, setDiscussions, loading, error, notAuthenticated } = useDiscussions();
    const location = useLocation();
    // Si on arrive depuis l'administration, on ouvre directement la discussion demandée.
    const [selectedId, setSelectedId] = useState<string | null>(location.state?.conversationId ?? null);
    const [draft, setDraft] = useState("");

    if (notAuthenticated) {
        return <Navigate to="/login" replace />;
    }

    const selected = discussions.find((discussion) => discussion.id === selectedId);

    function updateSelected(change: (discussion: Discussion) => Discussion) {
        setDiscussions(discussions.map((discussion) => (discussion.id === selectedId ? change(discussion) : discussion)));
    }

    function handleSend(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (draft.trim() === "") {
            return;
        }
        const time = new Date().toLocaleTimeString("fr-BE", { hour: "2-digit", minute: "2-digit" });
        const newMessage: ChatMessage = {
            id: String(Date.now()),
            own: true,
            author: "Vous",
            time,
            content: draft.trim(),
        };
        updateSelected((discussion) => ({
            ...discussion,
            lastTime: time,
            messages: [...discussion.messages, newMessage],
        }));
        setDraft("");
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
                </div>
                <div className="flex flex-1 flex-col gap-2 overflow-y-auto px-4 py-2">
                    {loading && <Body color="muted">Chargement…</Body>}
                    {error && <Body color="muted">Impossible de charger les discussions ({error})</Body>}
                    {!loading && !error && discussions.length === 0 && <Body color="muted">Aucune discussion.</Body>}
                    {discussions.map((discussion) => (
                        <ConversationItem
                            key={discussion.id}
                            subject={discussion.subject}
                            author={discussion.author}
                            preview={discussion.messages.at(-1)?.content ?? ""}
                            time={discussion.lastTime}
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
                            <MessageBubble key={message.id} own={message.own} author={message.author} time={message.time}>
                                {message.content}
                            </MessageBubble>
                        ))}
                    </div>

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
                        <IconButton icon="arrow_upward" label="Envoyer" variant="primary" type="submit" />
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
