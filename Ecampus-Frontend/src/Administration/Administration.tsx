import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { declinerAnnonce, validerAnnonce } from "../api/annonces.ts";
import { ouvrirConversation } from "../api/messagerie.ts";
import { useAuth } from "../auth/AuthContext.tsx";
import { Button } from "../components/Button.tsx";
import { Card } from "../components/Card.tsx";
import { ErrorMessage } from "../components/ErrorMessage.tsx";
import { FilterTabs } from "../components/FilterTabs.tsx";
import { StatusBadge, type Status } from "../components/StatusBadge.tsx";
import { Textarea } from "../components/Textarea.tsx";
import { Body, Label, Small, Subtitle, Title } from "../components/Typography.tsx";
import { useAllAnnonces } from "../hooks/useAllAnnonces.ts";
import type { Annonce, ValidationStatus } from "../types/annonce.ts";

/** Libellés des catégories (mêmes valeurs que la base de données). */
const CATEGORY_LABELS: Record<string, string> = {
    OBJET_TROUVE: "Objet trouvé",
    OBJET_A_DONNER: "Objet à donner",
    EVENEMENT: "Événement",
    APPEL_A_PROJET: "Appel à projet",
    PUBLICITE: "Publicité",
    ANNONCE_ADMINISTRATION: "Annonce de l'administration",
};

/** Filtre choisi dans les onglets : un statut, ou toutes les annonces. */
type Filter = Status | "all";

/** Statut du back → statut du badge et des onglets. */
const BADGE_STATUS: Record<ValidationStatus, Status> = {
    EN_ATTENTE: "pending",
    VALIDE: "validated",
    DECLINE: "declined",
};

/** @returns Le statut d'une annonce, dans le format du badge. */
function statusOf(annonce: Annonce): Status {
    return BADGE_STATUS[annonce.validationStatus];
}

/**
 * @param date - Une date au format YYYY-MM-DD.
 * @returns La date au format belge.
 */
function formatDate(date: string): string {
    return new Date(date).toLocaleDateString("fr-BE");
}

/**
 * Page d'administration : toutes les annonces, filtrées par statut, avec les actions de modération.
 * Les annonces viennent de useAllAnnonces (mock ou back). Valider / Refuser passent par l'API.
 *
 * @returns La liste des annonces à modérer.
 */
export function Administration() {
    const { annonces, setAnnonces, auteurs, loading, error: loadError } = useAllAnnonces();

    /** @returns « Prénom Nom » de l'auteur, ou « Auteur inconnu ». */
    function auteurOf(annonce: Annonce): string {
        return (annonce.auteurId && auteurs[annonce.auteurId]) || "Auteur inconnu";
    }
    const [filter, setFilter] = useState<Filter>("pending");

    /** Nombre d'annonces ayant ce statut (affiché dans les onglets). */
    function count(status: Status): number {
        return annonces.filter((annonce) => statusOf(annonce) === status).length;
    }

    const visibles = filter === "all" ? annonces : annonces.filter((annonce) => statusOf(annonce) === filter);

    /** Annonce en cours de validation ou de refus : ses boutons sont désactivés. */
    const [busyId, setBusyId] = useState<string | null>(null);
    const [actionError, setActionError] = useState("");

    /** Valide ou refuse une annonce côté back, puis la remplace par la version renvoyée. */
    async function moderate(id: string, action: (id: string) => Promise<Annonce>) {
        setBusyId(id);
        setActionError("");
        try {
            const updated = await action(id);
            setAnnonces((current) => current.map((annonce) => (annonce.id === id ? updated : annonce)));
        } catch {
            setActionError("L'action n'a pas pu être enregistrée. Réessaie plus tard.");
        } finally {
            setBusyId(null);
        }
    }

    const { user } = useAuth();
    const navigate = useNavigate();
    /** Annonce dont le formulaire « Demander des modifications » est ouvert (null = aucun). */
    const [requestingId, setRequestingId] = useState<string | null>(null);
    const [message, setMessage] = useState("");
    const [sending, setSending] = useState(false);
    const [error, setError] = useState("");
    /** Discussion ouverte pour chaque annonce : { idAnnonce: idDiscussion }. */
    const [conversationIds, setConversationIds] = useState<Record<string, string>>({});

    function openRequest(id: string) {
        setRequestingId(id);
        setMessage("");
        setError("");
    }

    function closeRequest() {
        setRequestingId(null);
        setMessage("");
        setError("");
    }

    /** Envoie le message à l'auteur : ouvre la discussion côté back. */
    async function sendRequest(annonce: Annonce) {
        if (user === null) return;
        if (message.trim() === "") {
            setError("Écris un message pour l'auteur.");
            return;
        }
        setSending(true);
        try {
            const conversation = await ouvrirConversation(annonce.id, user.id, message.trim());
            setConversationIds({ ...conversationIds, [annonce.id]: conversation.id });
            closeRequest();
        } catch {
            setError("Le message n'a pas pu être envoyé. Réessaie plus tard.");
        } finally {
            setSending(false);
        }
    }

    return (
        <div className="mx-auto flex max-w-4xl flex-col gap-6 p-6">
            <Title>Administration</Title>

            <FilterTabs
                label="Filtrer par statut"
                value={filter}
                onChange={setFilter}
                options={[
                    { value: "pending", label: `En attente (${count("pending")})` },
                    { value: "validated", label: `Acceptées (${count("validated")})` },
                    { value: "declined", label: `Refusées (${count("declined")})` },
                    { value: "all", label: "Toutes" },
                ]}
            />

            {actionError !== "" && <ErrorMessage>{actionError}</ErrorMessage>}

            {loading ? (
                <Body color="muted">Chargement des annonces…</Body>
            ) : loadError !== null ? (
                <ErrorMessage>Impossible de charger les annonces ({loadError}).</ErrorMessage>
            ) : visibles.length === 0 ? (
                <Body color="muted">Aucune annonce ici.</Body>
            ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                    {visibles.map((annonce) => (
                        <Card key={annonce.id} variant="dark">
                            <div className="flex items-center justify-between gap-3">
                                <Label color="primary">{CATEGORY_LABELS[annonce.categorie]}</Label>
                                <StatusBadge status={statusOf(annonce)} />
                            </div>
                            <Subtitle>{annonce.titre}</Subtitle>
                            <Body color="muted">{annonce.descriptionCourte || annonce.descriptionLongue}</Body>
                            <Small color="muted">
                                Par {auteurOf(annonce)} · Créée le {formatDate(annonce.createdAt)}
                            </Small>

                            {requestingId === annonce.id ? (
                                <div className="flex flex-col gap-2">
                                    <Textarea
                                        label={`Message à ${auteurOf(annonce)}`}
                                        placeholder="Explique ce qu'il faut modifier…"
                                        value={message}
                                        onChange={setMessage}
                                        disabled={sending}
                                    />
                                    {error !== "" && <ErrorMessage>{error}</ErrorMessage>}
                                    <div className="flex flex-wrap gap-2">
                                        <Button size="sm" icon="send" disabled={sending} onClick={() => sendRequest(annonce)}>
                                            {sending ? "Envoi…" : "Envoyer"}
                                        </Button>
                                        <Button size="sm" variant="ghost" disabled={sending} onClick={closeRequest}>
                                            Annuler
                                        </Button>
                                    </div>
                                </div>
                            ) : (
                                <div className="flex flex-wrap gap-2">
                                    {statusOf(annonce) !== "validated" && (
                                        <Button
                                            size="sm"
                                            icon="check"
                                            disabled={busyId === annonce.id}
                                            onClick={() => moderate(annonce.id, validerAnnonce)}
                                        >
                                            Valider
                                        </Button>
                                    )}
                                    {statusOf(annonce) !== "declined" && (
                                        <Button
                                            size="sm"
                                            variant="secondary"
                                            icon="close"
                                            disabled={busyId === annonce.id}
                                            onClick={() => moderate(annonce.id, declinerAnnonce)}
                                        >
                                            Refuser
                                        </Button>
                                    )}
                                    {conversationIds[annonce.id] ? (
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            icon="forum"
                                            onClick={() => navigate("/conversations", { state: { conversationId: conversationIds[annonce.id] } })}
                                        >
                                            Voir la discussion
                                        </Button>
                                    ) : (
                                        // Le back refuse qu'un admin modère sa propre annonce : on cache le bouton.
                                        annonce.auteurId !== user?.id && (
                                            <Button size="sm" variant="ghost" icon="chat" onClick={() => openRequest(annonce.id)}>
                                                Demander des modifications
                                            </Button>
                                        )
                                    )}
                                </div>
                            )}
                        </Card>
                    ))}
                </div>
            )}
        </div>
    );
}
