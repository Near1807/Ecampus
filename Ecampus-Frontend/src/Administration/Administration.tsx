import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { changerPriorite, declinerAnnonce, validerAnnonce } from "../api/annonces.ts";
import { ouvrirConversation } from "../api/messagerie.ts";
import { fetchTemplates } from "../api/templates.ts";
import { useAuth } from "../auth/AuthContext.tsx";
import { Button } from "../components/Button.tsx";
import { Card } from "../components/Card.tsx";
import { AnnonceModal } from "../components/detail/AnnonceModal.tsx";
import { ErrorMessage } from "../components/ErrorMessage.tsx";
import { FilterTabs } from "../components/FilterTabs.tsx";
import { PRIORITY_NAMES } from "../config/categories.ts";
import { Select } from "../components/Select.tsx";
import { StatusBadge, type Status } from "../components/StatusBadge.tsx";
import { Textarea } from "../components/Textarea.tsx";
import { Body, Label, Small, Subtitle, Title } from "../components/Typography.tsx";
import { useAllAnnonces } from "../hooks/useAllAnnonces.ts";
import { DEFAULT_ACCENT } from "../theme/tokens.ts";
import type { Annonce, NiveauPriorite, ValidationStatus } from "../types/annonce.ts";

/** Libellés des catégories (mêmes valeurs que la base de données). */
const CATEGORY_LABELS: Record<string, string> = {
    OBJET_TROUVE: "Objet trouvé",
    OBJET_A_DONNER: "Objet à donner",
    EVENEMENT: "Événement",
    APPEL_A_PROJET: "Appel à projet",
    PUBLICITE: "Publicité",
    ANNONCE_ADMINISTRATION: "Annonce de l'administration",
};

/** Choix d'importance proposés à la validation (du moins au plus visible). */
const PRIORITY_OPTIONS = (Object.keys(PRIORITY_NAMES) as NiveauPriorite[]).map((value) => ({
    value,
    label: PRIORITY_NAMES[value],
}));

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
 * @param date - Une date ISO (avec l'heure).
 * @returns La date et l'heure au format belge.
 */
function formatDateTime(date: string): string {
    return new Date(date).toLocaleString("fr-BE", { dateStyle: "short", timeStyle: "short" });
}

/** Une ligne « libellé : valeur » de la section Détails. */
function DetailRow({ label, children }: { label: string; children: string }) {
    return (
        <div className="flex flex-col gap-0.5">
            <Small color="muted">{label}</Small>
            {/* whitespace-pre-wrap : garde les retours à la ligne écrits par l'auteur. */}
            <div className="whitespace-pre-wrap">
                <Body>{children}</Body>
            </div>
        </div>
    );
}

/**
 * Page d'administration : toutes les annonces, filtrées par statut, avec les actions de modération.
 * Les annonces viennent de useAllAnnonces (mock ou back). Valider / Refuser passent par l'API.
 *
 * @returns La liste des annonces à modérer.
 */
export function Administration() {
    const { annonces, setAnnonces, auteurs, loading, error: loadError } = useAllAnnonces();
    const { user } = useAuth();
    // Un admin ne modère pas ses propres annonces (le back le refuse) : on ne les affiche pas.
    const aModerer = annonces.filter((annonce) => annonce.auteurId !== user?.id);

    /** @returns « Prénom Nom » de l'auteur, ou « Auteur inconnu ». */
    function auteurOf(annonce: Annonce): string {
        return (annonce.auteurId && auteurs[annonce.auteurId]) || "Auteur inconnu";
    }
    const [filter, setFilter] = useState<Filter>("pending");

    /** Nombre d'annonces ayant ce statut (affiché dans les onglets). */
    function count(status: Status): number {
        return aModerer.filter((annonce) => statusOf(annonce) === status).length;
    }

    const visibles = filter === "all" ? aModerer : aModerer.filter((annonce) => statusOf(annonce) === filter);

    /** Nom de chaque template : { id: nom }, pour la section Détails. */
    const [templateNames, setTemplateNames] = useState<Record<number, string>>({});
    useEffect(() => {
        const ctrl = new AbortController();
        fetchTemplates(ctrl.signal)
            .then((templates) => setTemplateNames(Object.fromEntries(templates.map((t) => [t.id, t.nom]))))
            .catch(() => {
                // Pas grave : on affichera le numéro du template à la place de son nom.
            });
        return () => ctrl.abort();
    }, []);

    /** Annonces dont la section Détails est dépliée : { idAnnonce: true }. */
    const [detailsOpen, setDetailsOpen] = useState<Record<string, boolean>>({});
    function toggleDetails(id: string) {
        setDetailsOpen({ ...detailsOpen, [id]: !detailsOpen[id] });
    }

    /** Annonce affichée en grand (aperçu), avec la position du bouton cliqué pour l'animation. */
    const [preview, setPreview] = useState<{ annonce: Annonce; rect: DOMRect } | null>(null);

    /** Importance choisie pour chaque annonce avant de la valider : { idAnnonce: priorité }. Standard par défaut. */
    const [priorities, setPriorities] = useState<Record<string, NiveauPriorite>>({});
    function priorityOf(id: string): NiveauPriorite {
        return priorities[id] ?? "STANDARD";
    }

    /** Annonce en cours de validation ou de refus : ses boutons sont désactivés. */
    const [busyId, setBusyId] = useState<string | null>(null);
    const [actionError, setActionError] = useState("");

    /** Valide ou refuse une annonce côté back, puis la remplace par la version renvoyée. */
    async function moderate(id: string, action: (id: string) => Promise<Annonce>) {
        setBusyId(id);
        setActionError("");
        try {
            const updated = await action(id);
            // Le back ne renvoie pas les images : on garde celle déjà chargée.
            setAnnonces((current) =>
                current.map((annonce) =>
                    annonce.id === id ? { ...updated, details: updated.details ?? annonce.details } : annonce,
                ),
            );
        } catch {
            setActionError("L'action n'a pas pu être enregistrée. Réessaie plus tard.");
        } finally {
            setBusyId(null);
        }
    }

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
                            {statusOf(annonce) === "validated" && (
                                // Importance modifiable à tout moment : un changement est enregistré tout de suite.
                                <div className="flex items-center gap-2">
                                    <Small color="muted">Importance :</Small>
                                    <div className="w-40">
                                        <Select
                                            label="Importance de l'annonce"
                                            value={annonce.niveauPriorite}
                                            options={PRIORITY_OPTIONS}
                                            onChange={(p) => moderate(annonce.id, (id) => changerPriorite(id, p))}
                                            disabled={busyId === annonce.id}
                                        />
                                    </div>
                                </div>
                            )}

                            <div className="flex flex-wrap gap-2">
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    icon={detailsOpen[annonce.id] ? "expand_less" : "expand_more"}
                                    aria-expanded={detailsOpen[annonce.id] ?? false}
                                    onClick={() => toggleDetails(annonce.id)}
                                >
                                    {detailsOpen[annonce.id] ? "Masquer les détails" : "Voir les détails"}
                                </Button>
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    icon="visibility"
                                    onClick={(event) =>
                                        setPreview({
                                            // En attente : l'aperçu montre l'importance choisie dans le menu,
                                            // pour voir le rendu avant de valider.
                                            annonce:
                                                statusOf(annonce) === "validated"
                                                    ? annonce
                                                    : { ...annonce, niveauPriorite: priorityOf(annonce.id) },
                                            rect: event.currentTarget.getBoundingClientRect(),
                                        })
                                    }
                                >
                                    Aperçu
                                </Button>
                            </div>

                            {detailsOpen[annonce.id] && (
                                <div className="flex flex-col gap-3 rounded-2xl border border-foreground/10 p-4">
                                    {annonce.descriptionCourte && (
                                        <DetailRow label="Description courte">{annonce.descriptionCourte}</DetailRow>
                                    )}
                                    <DetailRow label="Description longue">{annonce.descriptionLongue}</DetailRow>
                                    <DetailRow label="Modèle d'affichage">
                                        {templateNames[annonce.templateId] ?? `Template n°${annonce.templateId}`}
                                    </DetailRow>
                                    <DetailRow label="Événement">
                                        {annonce.eventDate ? formatDateTime(annonce.eventDate) : "Aucune date"}
                                    </DetailRow>
                                    <DetailRow label="Expire le">
                                        {annonce.expiresAt ? formatDate(annonce.expiresAt) : "Pas d'expiration"}
                                    </DetailRow>
                                </div>
                            )}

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
                                        <>
                                            {/* L'admin choisit l'importance de l'annonce au moment de la valider. */}
                                            <div className="w-40">
                                                <Select
                                                    label="Importance de l'annonce"
                                                    value={priorityOf(annonce.id)}
                                                    options={PRIORITY_OPTIONS}
                                                    onChange={(p) => setPriorities({ ...priorities, [annonce.id]: p })}
                                                    disabled={busyId === annonce.id}
                                                />
                                            </div>
                                            <Button
                                                size="sm"
                                                icon="check"
                                                disabled={busyId === annonce.id}
                                                onClick={() =>
                                                    moderate(annonce.id, (id) => validerAnnonce(id, priorityOf(id)))
                                                }
                                            >
                                                Valider
                                            </Button>
                                        </>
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
                                        <Button size="sm" variant="ghost" icon="chat" onClick={() => openRequest(annonce.id)}>
                                            Demander des modifications
                                        </Button>
                                    )}
                                </div>
                            )}
                        </Card>
                    ))}
                </div>
            )}

            {preview && (
                <AnnonceModal
                    annonce={preview.annonce}
                    accent={DEFAULT_ACCENT}
                    originRect={preview.rect}
                    onClose={() => setPreview(null)}
                />
            )}
        </div>
    );
}
