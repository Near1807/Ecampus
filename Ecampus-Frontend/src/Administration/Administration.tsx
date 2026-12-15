import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { changerPriorite, declinerAnnonce, remettreEnAttente, validerAnnonce } from "../api/annonces.ts";
import { ouvrirConversation } from "../api/messagerie.ts";
import { fetchTemplates } from "../api/templates.ts";
import { useAuth } from "../auth/AuthContext.tsx";
import { AnnonceThumbnail } from "../components/AnnonceThumbnail.tsx";
import { Button } from "../components/Button.tsx";
import { Card } from "../components/Card.tsx";
import { AnnonceModal } from "../components/detail/AnnonceModal.tsx";
import { ErrorMessage } from "../components/ErrorMessage.tsx";
import { FilterTabs } from "../components/FilterTabs.tsx";
import { Input } from "../components/Input.tsx";
import { PRIORITY_NAMES } from "../config/categories.ts";
import { Select } from "../components/Select.tsx";
import { StatusBadge, type Status } from "../components/StatusBadge.tsx";
import { Textarea } from "../components/Textarea.tsx";
import { Body, Label, Small, Subtitle, Title } from "../components/Typography.tsx";
import { useAllAnnonces } from "../hooks/useAllAnnonces.ts";
import { DEFAULT_ACCENT } from "../theme/tokens.ts";
import { withDerivedDetails } from "../utils/derivedDetails.ts";
import { matchesText } from "../utils/search.ts";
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

/**
 * Page d'administration : toutes les annonces, filtrées par statut, avec les actions de modération.
 * Les annonces viennent de useAllAnnonces (mock ou back). Valider / Refuser passent par l'API.
 *
 * @returns La liste des annonces à modérer.
 */
export function Administration() {
    const { annonces, setAnnonces, auteurs, loading, error: loadError } = useAllAnnonces();
    const { user } = useAuth();
    /** @returns « Prénom Nom » de l'auteur, ou « Auteur inconnu ». */
    function auteurOf(annonce: Annonce): string {
        return (annonce.auteurId && auteurs[annonce.auteurId]) || "Auteur inconnu";
    }

    const [search, setSearch] = useState("");
    // Un admin ne modère pas ses propres annonces (le back le refuse) : on ne les affiche pas.
    // La recherche s'applique aussi aux compteurs des onglets.
    const aModerer = annonces.filter(
        (annonce) =>
            annonce.auteurId !== user?.id &&
            matchesText(search, annonce.titre, annonce.descriptionCourte, annonce.descriptionLongue, auteurOf(annonce)),
    );
    const [filter, setFilter] = useState<Filter>("pending");

    /** Nombre d'annonces ayant ce statut (affiché dans les onglets). */
    function count(status: Status): number {
        return aModerer.filter((annonce) => statusOf(annonce) === status).length;
    }

    const visibles = filter === "all" ? aModerer : aModerer.filter((annonce) => statusOf(annonce) === filter);

    /** Nom de chaque template : { id: nom }, pour la ligne d'infos des cartes. */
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

    /** Annonce affichée en grand (aperçu), avec la position du bouton cliqué pour l'animation. */
    const [preview, setPreview] = useState<{ annonce: Annonce; rect: DOMRect } | null>(null);

    /** Importance choisie pour chaque annonce avant de la valider : { idAnnonce: priorité }. Standard par défaut. */
    const [priorities, setPriorities] = useState<Record<string, NiveauPriorite>>({});
    function priorityOf(id: string): NiveauPriorite {
        return priorities[id] ?? "STANDARD";
    }

    /**
     * Annonce telle qu'elle sera affichée : en attente, avec l'importance choisie dans le menu
     * (pour voir le rendu avant de valider) ; sinon telle quelle.
     */
    function previewOf(annonce: Annonce): Annonce {
        return statusOf(annonce) === "pending" ? { ...annonce, niveauPriorite: priorityOf(annonce.id) } : annonce;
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

    /** Ligne d'infos d'une carte : auteur, dates et modèle, séparés par « · ». */
    function meta(annonce: Annonce): string {
        return [
            `Par ${auteurOf(annonce)}`,
            `Créée le ${formatDate(annonce.createdAt)}`,
            `Modèle : ${templateNames[annonce.templateId] ?? `n°${annonce.templateId}`}`,
            annonce.eventDate ? `Événement : ${formatDateTime(annonce.eventDate)}` : null,
            annonce.expiresAt ? `Expire le ${formatDate(annonce.expiresAt)}` : null,
        ]
            .filter(Boolean)
            .join(" · ");
    }

    return (
        <div className="mx-auto flex max-w-4xl flex-col gap-6 p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <Title>Administration</Title>
                {/* Passage d'une page de gestion à l'autre (seul accès sur mobile : la barre du bas est pleine). */}
                <Button variant="secondary" icon="group" onClick={() => navigate("/utilisateurs")}>
                    Utilisateurs
                </Button>
            </div>

            <Input
                label="Rechercher une annonce"
                type="search"
                icon="search"
                placeholder="Titre, description ou auteur…"
                value={search}
                onChange={setSearch}
            />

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
                <Body color="muted">
                    {search.trim() !== "" ? "Aucune annonce ne correspond à ta recherche." : "Aucune annonce ici."}
                </Body>
            ) : (
                <div className="flex flex-col gap-4">
                    {visibles.map((annonce) => {
                        const status = statusOf(annonce);
                        const busy = busyId === annonce.id;
                        return (
                            <Card key={annonce.id} variant="dark">
                                {/* En-tête : catégorie à gauche, statut à droite */}
                                <div className="flex items-center justify-between gap-3">
                                    <Label color="primary">{CATEGORY_LABELS[annonce.categorie]}</Label>
                                    <StatusBadge status={status} />
                                </div>
                                {/* Texte à gauche, carte du tableau en miniature à droite (en dessous sur mobile). */}
                                <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                                    <div className="flex min-w-0 flex-1 flex-col gap-3">
                                        <Subtitle>{annonce.titre}</Subtitle>
                                        {/* Même style que <Body color="muted">, limité à 3 lignes : le texte complet est dans l'aperçu. */}
                                        <p className="line-clamp-3 font-serif text-[16px] leading-[24px] text-foreground/70">
                                            {annonce.descriptionCourte || annonce.descriptionLongue}
                                        </p>
                                        <Small color="muted">{meta(annonce)}</Small>
                                    </div>
                                    <AnnonceThumbnail
                                        annonce={previewOf(annonce)}
                                        onOpen={(shown, rect) => setPreview({ annonce: shown, rect })}
                                    />
                                </div>

                                {/* Barre d'actions : outils à gauche, décision à droite. */}
                                <div className="mt-1 border-t border-foreground/10 pt-4">
                                    {requestingId === annonce.id ? (
                                        <div className="flex flex-col gap-3">
                                            <Textarea
                                                label={`Message à ${auteurOf(annonce)}`}
                                                placeholder="Explique ce qu'il faut modifier…"
                                                value={message}
                                                onChange={setMessage}
                                                disabled={sending}
                                            />
                                            {error !== "" && <ErrorMessage>{error}</ErrorMessage>}
                                            <div className="flex flex-wrap justify-end gap-2">
                                                <Button size="sm" variant="ghost" disabled={sending} onClick={closeRequest}>
                                                    Annuler
                                                </Button>
                                                <Button size="sm" icon="send" disabled={sending} onClick={() => sendRequest(annonce)}>
                                                    {sending ? "Envoi…" : "Envoyer"}
                                                </Button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    icon="visibility"
                                                    onClick={(event) =>
                                                        setPreview({
                                                            annonce: previewOf(annonce),
                                                            rect: event.currentTarget.getBoundingClientRect(),
                                                        })
                                                    }
                                                >
                                                    Aperçu
                                                </Button>
                                                {conversationIds[annonce.id] ? (
                                                    <Button
                                                        size="sm"
                                                        variant="ghost"
                                                        icon="forum"
                                                        onClick={() =>
                                                            navigate("/conversations", {
                                                                state: { conversationId: conversationIds[annonce.id] },
                                                            })
                                                        }
                                                    >
                                                        Discussion
                                                    </Button>
                                                ) : (
                                                    <Button size="sm" variant="ghost" icon="chat" onClick={() => openRequest(annonce.id)}>
                                                        Message
                                                    </Button>
                                                )}
                                            </div>

                                            <div className="flex flex-wrap items-center gap-2">
                                                {status !== "declined" && (
                                                    // En attente : choisie avant de valider. Validée : enregistrée tout de suite.
                                                    <div className="w-36">
                                                        <Select
                                                            size="sm"
                                                            label="Importance de l'annonce"
                                                            value={status === "pending" ? priorityOf(annonce.id) : annonce.niveauPriorite}
                                                            options={PRIORITY_OPTIONS}
                                                            onChange={(p) =>
                                                                status === "pending"
                                                                    ? setPriorities({ ...priorities, [annonce.id]: p })
                                                                    : moderate(annonce.id, (id) => changerPriorite(id, p))
                                                            }
                                                            disabled={busy}
                                                        />
                                                    </div>
                                                )}
                                                {status === "pending" ? (
                                                    <>
                                                        <Button
                                                            size="sm"
                                                            variant="secondary"
                                                            icon="close"
                                                            disabled={busy}
                                                            onClick={() => moderate(annonce.id, declinerAnnonce)}
                                                        >
                                                            Refuser
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            icon="check"
                                                            disabled={busy}
                                                            onClick={() =>
                                                                moderate(annonce.id, (id) => validerAnnonce(id, priorityOf(id)))
                                                            }
                                                        >
                                                            Valider
                                                        </Button>
                                                    </>
                                                ) : (
                                                    // Déjà validée ou refusée : on repasse par « en attente » pour changer d'avis.
                                                    <Button
                                                        size="sm"
                                                        variant="secondary"
                                                        icon="undo"
                                                        disabled={busy}
                                                        onClick={() => {
                                                            if (
                                                                window.confirm(
                                                                    "Remettre cette annonce en attente ? Elle disparaîtra du tableau jusqu'à une nouvelle validation.",
                                                                )
                                                            ) {
                                                                moderate(annonce.id, remettreEnAttente);
                                                            }
                                                        }}
                                                    >
                                                        Remettre en attente
                                                    </Button>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}

            {preview && (
                <AnnonceModal
                    annonce={withDerivedDetails(preview.annonce)}
                    accent={DEFAULT_ACCENT}
                    originRect={preview.rect}
                    onClose={() => setPreview(null)}
                />
            )}
        </div>
    );
}
