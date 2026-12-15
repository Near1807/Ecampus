import { useEffect, useState, type FormEvent } from "react";
import { createAnnonce, deleteAnnonce, fetchMesAnnonces, updateAnnonce, type AnnonceInput } from "../api/annonces.ts";
import { deleteImage, fetchImages, uploadImage } from "../api/images.ts";
import { fetchTemplates } from "../api/templates.ts";
import { hasCard } from "../components/cards/registry.ts";
import type { Annonce, NiveauPriorite, ValidationStatus } from "../types/annonce.ts";
import { PRIORITY_NAMES } from "../config/categories.ts";
import { useLocation } from "react-router-dom";
import { Button } from "../components/Button.tsx";
import { Card } from "../components/Card.tsx";
import { ErrorMessage } from "../components/ErrorMessage.tsx";
import { ImagePicker, releaseImage, type PickedImage } from "../components/ImagePicker.tsx";
import { Input } from "../components/Input.tsx";
import { Select } from "../components/Select.tsx";
import { StatusBadge, type Status } from "../components/StatusBadge.tsx";
import { Textarea } from "../components/Textarea.tsx";
import { Body, Label, Small, Subtitle, Title } from "../components/Typography.tsx";
import { AnnonceThumbnail } from "../components/AnnonceThumbnail.tsx";
import { AnnonceModal } from "../components/detail/AnnonceModal.tsx";
import { DEFAULT_ACCENT } from "../theme/tokens.ts";
import { withDerivedDetails } from "../utils/derivedDetails.ts";
import { matchesText } from "../utils/search.ts";

/** Categories accepted by the database (CHECK on annonces.categorie). */
type Category =
    | "OBJET_TROUVE"
    | "OBJET_A_DONNER"
    | "EVENEMENT"
    | "APPEL_A_PROJET"
    | "PUBLICITE"
    | "ANNONCE_ADMINISTRATION";

const CATEGORIES: { value: Category; label: string }[] = [
    { value: "OBJET_TROUVE", label: "Objet trouvé" },
    { value: "OBJET_A_DONNER", label: "Objet à donner" },
    { value: "EVENEMENT", label: "Événement" },
    { value: "APPEL_A_PROJET", label: "Appel à projet" },
    { value: "PUBLICITE", label: "Publicité" },
    { value: "ANNONCE_ADMINISTRATION", label: "Annonce de l'administration" },
];

/** One choice of the template menu. The value is the id as text. */
type TemplateOption = { value: string; label: string };

/** Used until the API answers, or if it fails: STANDARD is always active (CHECK in the database). */
const STANDARD_ONLY: TemplateOption[] = [{ value: "0", label: "Standard" }];

/** Maximum length of annonces.titre (VARCHAR(255)). */
const TITLE_MAX_LENGTH = 255;

/** Maximum size of the picture of an announcement (the back accepts up to 10 MB). */
const MAX_IMAGE_SIZE_MB = 5;

/** The picture already saved for an announcement (one at most: the back replaces it on each upload). */
interface SavedImage {
    /** Needed to delete it. */
    id: string;
    url: string;
}

/**
 * An announcement owned by the current user.
 * Dates are YYYY-MM-DD strings, except eventDate (YYYY-MM-DDTHH:mm). Empty string means "not set".
 */
interface MyAnnonce {
    id: string;
    categorie: Category;
    templateId: number;
    titre: string;
    descriptionCourte: string;
    descriptionLongue: string;
    status: Status;
    /** Importance choisie par l'admin à la validation (lecture seule pour l'auteur). */
    niveauPriorite: NiveauPriorite;
    createdAt: string;
    eventDate: string;
    expiresAt: string;
    /** Lien facultatif. Chaîne vide = pas de lien. */
    lien: string;
    /** The picture already saved, or null. */
    image: SavedImage | null;
}

/** Content of the form: id is null while creating a new announcement. */
interface Draft {
    id: string | null;
    categorie: Category;
    templateId: number;
    titre: string;
    descriptionCourte: string;
    descriptionLongue: string;
    eventDate: string;
    expiresAt: string;
    /** Lien facultatif. Chaîne vide = pas de lien. */
    lien: string;
    /** New picture chosen during this edit, not saved yet (it will replace the saved one). */
    image: PickedImage | null;
    /** True when the user removed the saved picture without choosing a new one. */
    removeSaved: boolean;
}

const EMPTY_DRAFT: Draft = {
    id: null,
    categorie: "EVENEMENT",
    templateId: 0,
    titre: "",
    descriptionCourte: "",
    descriptionLongue: "",
    eventDate: "",
    expiresAt: "",
    lien: "",
    image: null,
    removeSaved: false,
};

/** Statut du back → statut du badge. */
const BADGE_STATUS: Record<ValidationStatus, Status> = {
    EN_ATTENTE: "pending",
    VALIDE: "validated",
    DECLINE: "declined",
};

/**
 * @param iso - Une date complète ISO (UTC), ou null.
 * @returns La date en heure locale au format YYYY-MM-DDTHH:mm (celui des champs du formulaire), ou "".
 */
function toLocalInput(iso: string | null | undefined): string {
    if (!iso) return "";
    const date = new Date(iso);
    // toISOString donne l'heure UTC : on la décale du fuseau horaire pour retrouver l'heure locale.
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/** Convertit une annonce du back au format de la page. */
function fromApi(annonce: Annonce): MyAnnonce {
    return {
        id: annonce.id,
        categorie: annonce.categorie as Category, // une annonce d'étudiant n'est jamais JOURNAL
        templateId: annonce.templateId,
        titre: annonce.titre,
        descriptionCourte: annonce.descriptionCourte ?? "",
        descriptionLongue: annonce.descriptionLongue,
        status: BADGE_STATUS[annonce.validationStatus],
        niveauPriorite: annonce.niveauPriorite,
        createdAt: toLocalInput(annonce.createdAt).slice(0, 10),
        eventDate: toLocalInput(annonce.eventDate),
        expiresAt: toLocalInput(annonce.expiresAt).slice(0, 10),
        lien: annonce.lien ?? "",
        image: null, // remplie après coup avec fetchImages (le back ne la renvoie pas avec l'annonce)
    };
}

/** Construit une annonce « comme sur le tableau » à partir du formulaire, pour l'aperçu. */
function draftToAnnonce(draft: Draft, savedImageUrl: string | undefined): Annonce {
    // La nouvelle photo choisie, sinon celle déjà enregistrée (sauf si elle vient d'être retirée).
    const imageUrl = draft.image?.previewUrl ?? (draft.removeSaved ? undefined : savedImageUrl);
    return {
        id: draft.id ?? "apercu",
        categorie: draft.categorie,
        titre: draft.titre.trim() || "Titre de l'annonce",
        descriptionCourte: draft.descriptionCourte.trim() || null,
        descriptionLongue: draft.descriptionLongue.trim() || "Description de l'annonce",
        niveauPriorite: "STANDARD", // l'importance est choisie par l'admin à la validation
        validationStatus: "EN_ATTENTE",
        templateId: draft.templateId,
        createdAt: new Date().toISOString(),
        eventDate: draft.eventDate !== "" ? new Date(draft.eventDate).toISOString() : null,
        expiresAt: draft.expiresAt !== "" ? new Date(`${draft.expiresAt}T23:59:59`).toISOString() : null,
        lien: draft.lien.trim() || null,
        details: imageUrl ? { imageUrl } : undefined,
    };
}

/** Formulaire pré-rempli avec une annonce existante (pour la modifier ou l'afficher en aperçu). */
function draftFrom(annonce: MyAnnonce): Draft {
    return {
        id: annonce.id,
        categorie: annonce.categorie,
        templateId: annonce.templateId,
        titre: annonce.titre,
        descriptionCourte: annonce.descriptionCourte,
        descriptionLongue: annonce.descriptionLongue,
        eventDate: annonce.eventDate,
        expiresAt: annonce.expiresAt,
        lien: annonce.lien,
        image: null,
        removeSaved: false,
    };
}

/** Statut du badge → statut du back (inverse de BADGE_STATUS). */
const API_STATUS: Record<Status, ValidationStatus> = {
    pending: "EN_ATTENTE",
    validated: "VALIDE",
    declined: "DECLINE",
};

/** Une de mes annonces, telle qu'elle apparaît au tableau (avec son vrai statut et son importance). */
function myAnnonceToAnnonce(annonce: MyAnnonce): Annonce {
    return {
        ...draftToAnnonce(draftFrom(annonce), annonce.image?.url),
        validationStatus: API_STATUS[annonce.status],
        niveauPriorite: annonce.niveauPriorite,
    };
}

/** @returns Today's date as a YYYY-MM-DD string. */
function today(): string {
    return new Date().toISOString().slice(0, 10);
}

/** Durée d'affichage par défaut et maximale (mêmes règles que le back : 7 jours, un an). */
const DEFAULT_EXPIRATION_DAYS = 7;
const MAX_EXPIRATION_DAYS = 365;

/**
 * @param days - Number of days to add to today (0 = today).
 * @returns That local date as a YYYY-MM-DD string (the format of the date field).
 */
function inDays(days: number): string {
    const date = new Date();
    date.setDate(date.getDate() + days);
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${month}-${day}`;
}

/** @returns An empty form for a new announcement, which expires in one week by default. */
function newDraft(): Draft {
    return { ...EMPTY_DRAFT, expiresAt: inDays(DEFAULT_EXPIRATION_DAYS) };
}

/**
 * @param date - A YYYY-MM-DD string, or an empty string.
 * @returns The date in the Belgian format, or an empty string.
 */
function formatDate(date: string): string {
    return date === "" ? "" : new Date(date).toLocaleDateString("fr-BE");
}

/**
 * @param dateTime - A YYYY-MM-DDTHH:mm string, or an empty string.
 * @returns The date and time in the Belgian format, or an empty string.
 */
function formatDateTime(dateTime: string): string {
    return dateTime === "" ? "" : new Date(dateTime).toLocaleString("fr-BE", { dateStyle: "short", timeStyle: "short" });
}

/**
 * My announcements page: the announcements of the current user, with a form to create or edit one.
 * The form only contains what the user decides; the author, the creation date, the moderation fields
 * and the priority are filled by the back-end.
 * The list is loaded, created, edited and deleted through the API.
 *
 * @returns The list view, or the form view while an announcement is being written.
 */
export function MesAnnonces() {
    const [annonces, setAnnonces] = useState<MyAnnonce[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");

    // Choix du menu « Modèle d'affichage » : templates actifs en base ET dessinables par le front.
    const [templateOptions, setTemplateOptions] = useState<TemplateOption[]>(STANDARD_ONLY);
    useEffect(() => {
        const ctrl = new AbortController();
        fetchTemplates(ctrl.signal)
            .then((templates) => {
                const options = templates
                    .filter((t) => hasCard(t.code))
                    .map((t) => ({ value: String(t.id), label: t.nom }));
                if (options.length > 0) setTemplateOptions(options);
            })
            .catch(() => {
                // Pas grave : on garde « Standard », toujours disponible.
            });
        return () => ctrl.abort();
    }, []);

    // Au premier affichage : charge mes annonces depuis l'API (ou le mock), puis leurs images.
    useEffect(() => {
        const ctrl = new AbortController();

        // La photo de chaque annonce, demandée en parallèle. Si celle d'une annonce
        // ne se charge pas, elle reste simplement sans photo.
        async function loadImages(data: Annonce[]) {
            const imageById = new Map<string, SavedImage>();
            await Promise.all(
                data.map(async (annonce) => {
                    try {
                        const images = await fetchImages(annonce.id, ctrl.signal);
                        // La première, comme sur le tableau (withFirstImage).
                        if (images.length > 0) imageById.set(annonce.id, { id: images[0].id, url: images[0].url });
                    } catch {
                        // Pas grave : l'annonce s'affiche sans image.
                    }
                }),
            );
            if (ctrl.signal.aborted) return;
            // Mise à jour « fonctionnelle » (current => ...) : on part de la liste actuelle, pour ne pas
            // effacer une annonce créée pendant le chargement des images.
            setAnnonces((current) =>
                current.map((annonce) => ({ ...annonce, image: imageById.get(annonce.id) ?? annonce.image })),
            );
        }

        fetchMesAnnonces(ctrl.signal)
            .then((data) => {
                setAnnonces(data.map(fromApi));
                void loadImages(data); // pas de await : la liste s'affiche sans attendre les images
            })
            .catch((e: unknown) => {
                if (!ctrl.signal.aborted) setLoadError(e instanceof Error ? e.message : "Erreur inconnue");
            })
            .finally(() => {
                if (!ctrl.signal.aborted) setLoading(false);
            });
        return () => ctrl.abort();
    }, []);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);
    /** Position de l'aperçu live cliqué quand la fiche complète est ouverte (pour l'animation), sinon null. */
    const [previewRect, setPreviewRect] = useState<DOMRect | null>(null);
    const [deleteError, setDeleteError] = useState("");
    const [search, setSearch] = useState("");
    /** Annonce de la liste ouverte en aperçu, avec la position de sa miniature (pour l'animation). */
    const [listPreview, setListPreview] = useState<{ annonce: Annonce; rect: DOMRect } | null>(null);
    const location = useLocation();
    // Chaque clic sur « Publier une annonce » crée une navigation avec une clé unique.
    // On ouvre le formulaire une seule fois par clé (sinon il se rouvrirait après « Annuler »).
    const [handledKey, setHandledKey] = useState<string | null>(null);
    if (location.state?.nouvelle && location.key !== handledKey) {
        setHandledKey(location.key);
        setError("");
        setDraft((current) => current ?? newDraft());
    }

    function startNew() {
        setError("");
        setDraft(newDraft());
    }

    function startEdit(annonce: MyAnnonce) {
        setError("");
        setDraft(draftFrom(annonce));
    }

    async function handleDelete(annonce: MyAnnonce) {
        if (!window.confirm(`Supprimer l'annonce « ${annonce.titre} » ? Cette action est définitive.`)) {
            return;
        }
        setDeleteError("");
        try {
            await deleteAnnonce(annonce.id);
            setAnnonces((current) => current.filter((a) => a.id !== annonce.id));
        } catch {
            setDeleteError(`L'annonce « ${annonce.titre} » n'a pas pu être supprimée. Réessaie plus tard.`);
        }
    }

    function cancel() {
        // Free the browser memory used by the previews that will never be saved.
        if (draft !== null) {
            releaseImage(draft.image);
        }
        setError("");
        setDraft(null);
    }

    function updateDraft(change: Partial<Draft>) {
        if (draft === null) {
            return;
        }
        setDraft({ ...draft, ...change });
    }

    /** Nouvelle photo choisie : elle remplace la précédente (nouvelle ou enregistrée). */
    function pickImage(image: PickedImage) {
        if (draft === null) return;
        releaseImage(draft.image);
        setDraft({ ...draft, image });
    }

    /** « Retirer » : plus de photo du tout (ni la nouvelle, ni celle enregistrée). */
    function removeImage() {
        if (draft === null) return;
        releaseImage(draft.image);
        setDraft({ ...draft, image: null, removeSaved: true });
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (draft === null) {
            return;
        }
        // Same rules as the database: title and long description are mandatory,
        // and the expiration date must come after the creation date (chk_annonces_dates).
        if (draft.titre.trim() === "" || draft.descriptionLongue.trim() === "") {
            setError("Le titre et la description sont obligatoires.");
            return;
        }
        if (draft.expiresAt !== "" && draft.expiresAt <= today()) {
            setError("La date d'expiration doit être après aujourd'hui.");
            return;
        }
        if (draft.expiresAt > inDays(MAX_EXPIRATION_DAYS)) {
            setError("Une annonce peut rester affichée au maximum un an.");
            return;
        }
        // Même règle que le back et la base : seuls les liens web sont acceptés.
        if (draft.lien.trim() !== "" && !/^https?:\/\/\S+$/i.test(draft.lien.trim())) {
            setError("Le lien doit commencer par http:// ou https://");
            return;
        }
        const input: AnnonceInput = {
            categorie: draft.categorie,
            templateId: draft.templateId,
            titre: draft.titre.trim(),
            descriptionCourte: draft.descriptionCourte.trim() || null,
            descriptionLongue: draft.descriptionLongue.trim(),
            // Le champ est en heure locale : new Date() le lit comme tel, toISOString() le passe en UTC.
            eventDate: draft.eventDate !== "" ? new Date(draft.eventDate).toISOString() : null,
            // L'annonce expire à la fin de la journée choisie.
            expiresAt: draft.expiresAt !== "" ? new Date(`${draft.expiresAt}T23:59:59`).toISOString() : null,
            lien: draft.lien.trim() || null,
        };
        setSaving(true);
        setError("");
        try {
            // 1. Le texte de l'annonce.
            const saved = draft.id === null ? await createAnnonce(input) : await updateAnnonce(draft.id, input);
            let image = annonces.find((a) => a.id === saved.id)?.image ?? null;

            // 2. La photo : la nouvelle (le back remplace l'ancienne tout seul), ou le retrait de l'ancienne.
            let photoFailed = false;
            try {
                if (draft.image) {
                    const uploaded = await uploadImage(saved.id, draft.image.file);
                    image = { id: uploaded.id, url: uploaded.url };
                } else if (draft.removeSaved && image) {
                    await deleteImage(image.id);
                    image = null;
                }
            } catch {
                photoFailed = true;
            }

            const mine: MyAnnonce = { ...fromApi(saved), image };
            setAnnonces(
                draft.id === null ? [mine, ...annonces] : annonces.map((annonce) => (annonce.id === saved.id ? mine : annonce)),
            );
            if (photoFailed) {
                // L'annonce existe déjà : le formulaire passe en modification (id rempli) pour
                // qu'un nouvel essai ne crée pas de doublon, et garde le choix de photo à refaire.
                setDraft({ ...draft, id: saved.id });
                setError(
                    "L'annonce est enregistrée, mais la photo n'a pas pu être " +
                    (draft.image ? "envoyée" : "retirée") + ". Réessaie.",
                );
                return;
            }
            // La photo est dans le bucket : son aperçu local ne sert plus.
            releaseImage(draft.image);
            setDraft(null);
        } catch {
            setError("L'annonce n'a pas pu être enregistrée. Réessaie plus tard.");
        } finally {
            setSaving(false);
        }
    }

    if (draft !== null) {
        // L'annonce modifiée telle qu'enregistrée (undefined pour une nouvelle annonce).
        const savedAnnonce = annonces.find((a) => a.id === draft.id);
        // Photo déjà enregistrée (utilisée si aucune nouvelle photo n'est choisie).
        const savedImageUrl = savedAnnonce?.image?.url;
        // Photo montrée dans le formulaire : la nouvelle, sinon celle enregistrée (sauf si retirée).
        const shownImageUrl = draft.image?.previewUrl ?? (draft.removeSaved ? null : savedImageUrl ?? null);
        return (
            <div className="mx-auto flex max-w-2xl flex-col gap-6 p-6 lg:max-w-5xl">
                <div className="flex items-center justify-between gap-4">
                    <Title>{draft.id === null ? "Nouvelle annonce" : "Modifier l'annonce"}</Title>
                    <Button variant="ghost" icon="arrow_back" onClick={cancel}>
                        Retour
                    </Button>
                </div>

                {/* Ordinateur : formulaire à gauche, aperçu à droite. Mobile : aperçu au-dessus du formulaire. */}
                <div className="flex flex-col gap-6 lg:flex-row-reverse lg:items-start">
                    {/* Aperçu live : se redessine à chaque modification du formulaire. Clic = fiche complète. */}
                    <aside className="flex flex-col items-center gap-2 lg:sticky lg:top-6">
                        <Label color="muted">Aperçu sur le tableau</Label>
                        <AnnonceThumbnail
                            annonce={draftToAnnonce(draft, savedImageUrl)}
                            maxWidth={320}
                            maxHeight={300}
                            onOpen={(_, rect) => setPreviewRect(rect)}
                        />
                    </aside>

                <form onSubmit={handleSubmit} className="flex min-w-0 flex-1 flex-col gap-5">
                    <div className="flex flex-col gap-1.5">
                        <Label color="muted">Catégorie</Label>
                        <Select
                            label="Catégorie"
                            value={draft.categorie}
                            options={CATEGORIES}
                            onChange={(categorie) => updateDraft({ categorie })}
                        />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <Label color="muted">Modèle d'affichage</Label>
                        <Select
                            label="Modèle d'affichage"
                            value={String(draft.templateId)}
                            options={
                                // Annonce existante dont le template a été désactivé : on le signale
                                // au lieu d'afficher un autre choix (le back refuserait l'enregistrement).
                                templateOptions.some((o) => o.value === String(draft.templateId))
                                    ? templateOptions
                                    : [
                                          { value: String(draft.templateId), label: "Modèle désactivé : choisis-en un autre" },
                                          ...templateOptions,
                                      ]
                            }
                            onChange={(templateId) => updateDraft({ templateId: Number(templateId) })}
                        />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <Label color="muted">Titre</Label>
                        <Input
                            label="Titre"
                            placeholder="Titre de l'annonce"
                            maxLength={TITLE_MAX_LENGTH}
                            value={draft.titre}
                            onChange={(titre) => updateDraft({ titre })}
                        />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <Label color="muted">Description courte (facultative)</Label>
                        <Input
                            label="Description courte"
                            placeholder="Une phrase pour le tableau"
                            value={draft.descriptionCourte}
                            onChange={(descriptionCourte) => updateDraft({ descriptionCourte })}
                        />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <Label color="muted">Description</Label>
                        <Textarea
                            label="Description"
                            placeholder="Tous les détails de l'annonce"
                            value={draft.descriptionLongue}
                            onChange={(descriptionLongue) => updateDraft({ descriptionLongue })}
                        />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <Label color="muted">Date de l'événement (facultative)</Label>
                        <Input
                            label="Date de l'événement"
                            type="datetime-local"
                            value={draft.eventDate}
                            onChange={(eventDate) => updateDraft({ eventDate })}
                        />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <Label color="muted">Lien (facultatif)</Label>
                        <Input
                            label="Lien"
                            type="url"
                            placeholder="https://…"
                            value={draft.lien}
                            onChange={(lien) => updateDraft({ lien })}
                        />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <Label color="muted">Date d'expiration (1 an maximum, une semaine si vide)</Label>
                        <Input
                            label="Date d'expiration"
                            type="date"
                            min={inDays(1)}
                            max={inDays(MAX_EXPIRATION_DAYS)}
                            value={draft.expiresAt}
                            onChange={(expiresAt) => updateDraft({ expiresAt })}
                        />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <Label color="muted">Photo (facultative)</Label>
                        <ImagePicker
                            label="Photo de l'annonce"
                            currentUrl={shownImageUrl}
                            onPick={pickImage}
                            onRemove={removeImage}
                            onError={setError}
                            maxSizeMb={MAX_IMAGE_SIZE_MB}
                        />
                    </div>

                    {/* Règle du back : toute modification par l'auteur renvoie l'annonce en modération. */}
                    {savedAnnonce && savedAnnonce.status !== "pending" && (
                        <Small color="muted">
                            En enregistrant, ton annonce repassera en modération : un administrateur devra la valider à nouveau.
                        </Small>
                    )}

                    {error !== "" && <ErrorMessage>{error}</ErrorMessage>}

                    <div className="flex flex-wrap gap-3">
                        <Button type="submit" icon="check" disabled={saving}>
                            {saving ? "Enregistrement…" : "Enregistrer"}
                        </Button>
                        <Button variant="secondary" onClick={cancel}>
                            Annuler
                        </Button>
                    </div>
                </form>
                </div>

                {previewRect && (
                    <AnnonceModal
                        annonce={withDerivedDetails(draftToAnnonce(draft, savedImageUrl))}
                        accent={DEFAULT_ACCENT}
                        originRect={previewRect}
                        onClose={() => setPreviewRect(null)}
                    />
                )}
            </div>
        );
    }

    const visibles = annonces.filter((annonce) =>
        matchesText(search, annonce.titre, annonce.descriptionCourte, annonce.descriptionLongue),
    );

    /** Ligne d'infos d'une carte : dates et importance, séparées par « · ». */
    function metaOf(annonce: MyAnnonce): string {
        return [
            `Créée le ${formatDate(annonce.createdAt)}`,
            annonce.expiresAt !== "" ? `Expire le ${formatDate(annonce.expiresAt)}` : null,
            annonce.eventDate !== "" ? `Événement : ${formatDateTime(annonce.eventDate)}` : null,
            // Choisie par l'admin qui a validé l'annonce.
            annonce.status === "validated" ? `Importance : ${PRIORITY_NAMES[annonce.niveauPriorite]}` : null,
        ]
            .filter(Boolean)
            .join(" · ");
    }

    return (
        <div className="mx-auto flex max-w-4xl flex-col gap-6 p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <Title>Mes annonces</Title>
                <Button icon="add" onClick={startNew}>
                    Nouvelle annonce
                </Button>
            </div>

            <Input
                label="Rechercher dans mes annonces"
                type="search"
                icon="search"
                placeholder="Titre ou description…"
                value={search}
                onChange={setSearch}
            />

            {deleteError !== "" && <ErrorMessage>{deleteError}</ErrorMessage>}

            {loading ? (
                <Body color="muted">Chargement de tes annonces…</Body>
            ) : loadError !== "" ? (
                <ErrorMessage>Impossible de charger tes annonces ({loadError}).</ErrorMessage>
            ) : annonces.length === 0 ? (
                <Body color="muted">Tu n'as pas encore d'annonce.</Body>
            ) : visibles.length === 0 ? (
                <Body color="muted">Aucune annonce ne correspond à ta recherche.</Body>
            ) : (
                <div className="flex flex-col gap-4">
                    {visibles.map((annonce) => (
                        <Card key={annonce.id} variant="dark">
                            {/* En-tête : catégorie à gauche, statut à droite (comme les pages de gestion). */}
                            <div className="flex items-center justify-between gap-3">
                                <Label color="primary">
                                    {CATEGORIES.find((category) => category.value === annonce.categorie)?.label}
                                </Label>
                                <StatusBadge status={annonce.status} />
                            </div>
                            {/* Texte à gauche, carte du tableau en miniature à droite (en dessous sur mobile). Clic = fiche complète. */}
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                                <div className="flex min-w-0 flex-1 flex-col gap-3">
                                    <Subtitle>{annonce.titre}</Subtitle>
                                    {/* Même style que <Body color="muted">, limité à 3 lignes. */}
                                    <p className="line-clamp-3 font-serif text-[16px] leading-[24px] text-foreground/70">
                                        {annonce.descriptionCourte || annonce.descriptionLongue}
                                    </p>
                                    <Small color="muted">{metaOf(annonce)}</Small>
                                </div>
                                <AnnonceThumbnail
                                    annonce={myAnnonceToAnnonce(annonce)}
                                    onOpen={(shown, rect) => setListPreview({ annonce: shown, rect })}
                                />
                            </div>

                            {/* Barre d'actions : supprimer / modifier à droite. */}
                            <div className="mt-1 flex flex-wrap items-center justify-end gap-3 border-t border-foreground/10 pt-4">
                                <div className="flex flex-wrap items-center gap-2">
                                    <Button size="sm" variant="secondary" icon="delete" onClick={() => handleDelete(annonce)}>
                                        Supprimer
                                    </Button>
                                    <Button size="sm" icon="edit" onClick={() => startEdit(annonce)}>
                                        Modifier
                                    </Button>
                                </div>
                            </div>
                        </Card>
                    ))}
                </div>
            )}

            {listPreview && (
                <AnnonceModal
                    annonce={withDerivedDetails(listPreview.annonce)}
                    accent={DEFAULT_ACCENT}
                    originRect={listPreview.rect}
                    onClose={() => setListPreview(null)}
                />
            )}
        </div>
    );
}