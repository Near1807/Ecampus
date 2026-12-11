import { useEffect, useState, type FormEvent } from "react";
import { createAnnonce, deleteAnnonce, fetchMesAnnonces, updateAnnonce, type AnnonceInput } from "../api/annonces.ts";
import { fetchImages, uploadImage } from "../api/images.ts";
import { fetchTemplates } from "../api/templates.ts";
import { hasCard } from "../components/cards/registry.ts";
import type { Annonce, NiveauPriorite, ValidationStatus } from "../types/annonce.ts";
import { PRIORITY_NAMES } from "../config/categories.ts";
import { useLocation } from "react-router-dom";
import { Button } from "../components/Button.tsx";
import { Card } from "../components/Card.tsx";
import { ErrorMessage } from "../components/ErrorMessage.tsx";
import { IconButton } from "../components/IconButton.tsx";
import { ImagePicker, releaseImages, type PickedImage } from "../components/ImagePicker.tsx";
import { Input } from "../components/Input.tsx";
import { Select } from "../components/Select.tsx";
import { StatusBadge, type Status } from "../components/StatusBadge.tsx";
import { Textarea } from "../components/Textarea.tsx";
import { Body, Label, Small, Subtitle, Title } from "../components/Typography.tsx";
import { AnnonceModal } from "../components/detail/AnnonceModal.tsx";
import { DEFAULT_ACCENT } from "../theme/tokens.ts";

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

/** Limits of the pictures of one announcement. Provisional values, to be decided with the team. */
const MAX_IMAGES = 5;
const MAX_IMAGE_SIZE_MB = 5;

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
    /** Addresses of the pictures already saved. */
    imageUrls: string[];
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
    /** Pictures chosen during this edit, not saved yet. */
    images: PickedImage[];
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
    images: [],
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
        imageUrls: [], // remplies après coup avec fetchImages (le back ne les renvoie pas avec l'annonce)
    };
}

/** Construit une annonce « comme sur le tableau » à partir du formulaire, pour l'aperçu. */
function draftToAnnonce(draft: Draft, savedImageUrl: string | undefined): Annonce {
    const imageUrl = draft.images[0]?.previewUrl ?? savedImageUrl;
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
        details: imageUrl ? { imageUrl } : undefined,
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

        // Les images de chaque annonce, demandées en parallèle. Si celles d'une annonce
        // ne se chargent pas, elle reste simplement sans image.
        async function loadImages(data: Annonce[]) {
            const urlsById = new Map<string, string[]>();
            await Promise.all(
                data.map(async (annonce) => {
                    try {
                        const images = await fetchImages(annonce.id, ctrl.signal);
                        urlsById.set(annonce.id, images.map((image) => image.url));
                    } catch {
                        // Pas grave : l'annonce s'affiche sans image.
                    }
                }),
            );
            if (ctrl.signal.aborted) return;
            // Mise à jour « fonctionnelle » (current => ...) : on part de la liste actuelle, pour ne pas
            // effacer une annonce créée pendant le chargement des images.
            setAnnonces((current) =>
                current.map((annonce) => ({ ...annonce, imageUrls: urlsById.get(annonce.id) ?? annonce.imageUrls })),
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
    /** Position du bouton « Aperçu » quand l'aperçu est ouvert (pour l'animation), sinon null. */
    const [previewRect, setPreviewRect] = useState<DOMRect | null>(null);
    const [deleteError, setDeleteError] = useState("");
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
        setDraft({
            id: annonce.id,
            categorie: annonce.categorie,
            templateId: annonce.templateId,
            titre: annonce.titre,
            descriptionCourte: annonce.descriptionCourte,
            descriptionLongue: annonce.descriptionLongue,
            eventDate: annonce.eventDate,
            expiresAt: annonce.expiresAt,
            images: [],
        });
    }

    async function handleDelete(annonce: MyAnnonce) {
        if (!window.confirm(`Supprimer l'annonce « ${annonce.titre} » ? Cette action est définitive.`)) {
            return;
        }
        setDeleteError("");
        try {
            await deleteAnnonce(annonce.id);
            // Libère la mémoire des aperçus d'images (locaux tant que l'upload n'existe pas).
            annonce.imageUrls.forEach((url) => URL.revokeObjectURL(url));
            setAnnonces((current) => current.filter((a) => a.id !== annonce.id));
        } catch {
            setDeleteError(`L'annonce « ${annonce.titre} » n'a pas pu être supprimée. Réessaie plus tard.`);
        }
    }

    function cancel() {
        // Free the browser memory used by the previews that will never be saved.
        if (draft !== null) {
            releaseImages(draft.images);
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

    /**
     * Envoie les images une par une (dans l'ordre choisi), sans s'arrêter à la première erreur.
     * Renvoie les adresses publiques des images envoyées, et la liste des images qui ont échoué.
     */
    async function uploadAll(
        annonceId: string,
        images: PickedImage[],
    ): Promise<{ urls: string[]; failed: PickedImage[] }> {
        const urls: string[] = [];
        const failed: PickedImage[] = [];
        for (const image of images) {
            try {
                const uploaded = await uploadImage(annonceId, image.file);
                urls.push(uploaded.url);
            } catch {
                failed.push(image);
            }
        }
        return { urls, failed };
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
        };
        setSaving(true);
        setError("");
        try {
            let savedId: string;
            let failed: PickedImage[];
            if (draft.id === null) {
                const created = await createAnnonce(input);
                const result = await uploadAll(created.id, draft.images);
                savedId = created.id;
                failed = result.failed;
                setAnnonces([{ ...fromApi(created), imageUrls: result.urls }, ...annonces]);
            } else {
                const updated = await updateAnnonce(draft.id, input);
                const result = await uploadAll(updated.id, draft.images);
                savedId = updated.id;
                failed = result.failed;
                setAnnonces(
                    annonces.map((annonce) =>
                        annonce.id === draft.id
                            ? { ...fromApi(updated), imageUrls: [...annonce.imageUrls, ...result.urls] }
                            : annonce,
                    ),
                );
            }
            // Les images envoyées sont dans le bucket : leurs aperçus locaux ne servent plus.
            releaseImages(draft.images.filter((image) => !failed.includes(image)));
            if (failed.length > 0) {
                // L'annonce existe déjà : le formulaire passe en modification (id rempli) pour
                // qu'un nouvel essai ne crée pas de doublon, et ne garde que les images ratées.
                setDraft({ ...draft, id: savedId, images: failed });
                setError(
                    "L'annonce est enregistrée, mais " + failed.length +
                    " image(s) n'ont pas pu être envoyées. Réessaie, ou retire-les.",
                );
                return;
            }
            setDraft(null);
        } catch {
            setError("L'annonce n'a pas pu être enregistrée. Réessaie plus tard.");
        } finally {
            setSaving(false);
        }
    }

    if (draft !== null) {
        return (
            <div className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
                <div className="flex items-center justify-between gap-4">
                    <Title>{draft.id === null ? "Nouvelle annonce" : "Modifier l'annonce"}</Title>
                    <Button variant="ghost" icon="arrow_back" onClick={cancel}>
                        Retour
                    </Button>
                </div>

                <form onSubmit={handleSubmit} className="flex flex-col gap-5">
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
                        <Label color="muted">Images (facultatives, {MAX_IMAGES} maximum)</Label>
                        <ImagePicker
                            label="Images de l'annonce"
                            images={draft.images}
                            onChange={(images) => updateDraft({ images })}
                            onError={setError}
                            maxImages={MAX_IMAGES}
                            maxSizeMb={MAX_IMAGE_SIZE_MB}
                        />
                    </div>

                    {error !== "" && <ErrorMessage>{error}</ErrorMessage>}

                    <div className="flex flex-wrap gap-3">
                        <Button type="submit" icon="check" disabled={saving}>
                            {saving ? "Enregistrement…" : "Enregistrer"}
                        </Button>
                        <Button
                            variant="secondary"
                            icon="visibility"
                            onClick={(event) => setPreviewRect(event.currentTarget.getBoundingClientRect())}
                        >
                            Aperçu
                        </Button>
                        <Button variant="secondary" onClick={cancel}>
                            Annuler
                        </Button>
                    </div>
                </form>

                {previewRect && (
                    <AnnonceModal
                        annonce={draftToAnnonce(draft, annonces.find((a) => a.id === draft.id)?.imageUrls[0])}
                        accent={DEFAULT_ACCENT}
                        originRect={previewRect}
                        onClose={() => setPreviewRect(null)}
                    />
                )}
            </div>
        );
    }

    return (
        <div className="mx-auto flex max-w-4xl flex-col gap-6 p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <Title>Mes annonces</Title>
                <Button icon="add" onClick={startNew}>
                    Nouvelle annonce
                </Button>
            </div>

            {deleteError !== "" && <ErrorMessage>{deleteError}</ErrorMessage>}

            {loading ? (
                <Body color="muted">Chargement de tes annonces…</Body>
            ) : loadError !== "" ? (
                <ErrorMessage>Impossible de charger tes annonces ({loadError}).</ErrorMessage>
            ) : annonces.length === 0 ? (
                <Body color="muted">Tu n'as pas encore d'annonce.</Body>
            ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                    {annonces.map((annonce) => (
                        <Card key={annonce.id} variant="dark">
                            {annonce.imageUrls.length > 0 && (
                                <img
                                    src={annonce.imageUrls[0]}
                                    alt=""
                                    className="aspect-video w-full rounded-sm object-cover"
                                />
                            )}
                            <div className="flex items-center justify-between gap-3">
                                <Label color="primary">
                                    {CATEGORIES.find((category) => category.value === annonce.categorie)?.label}
                                </Label>
                                <StatusBadge status={annonce.status} />
                            </div>
                            <Subtitle>{annonce.titre}</Subtitle>
                            {annonce.descriptionCourte !== "" && <Body color="muted">{annonce.descriptionCourte}</Body>}
                            {annonce.eventDate !== "" && <Small>Événement : {formatDateTime(annonce.eventDate)}</Small>}
                            {annonce.status === "validated" && (
                                // Choisie par l'admin qui a validé l'annonce.
                                <Small color="muted">Importance : {PRIORITY_NAMES[annonce.niveauPriorite]}</Small>
                            )}
                            <div className="flex items-center justify-between gap-3">
                                <Small color="muted">
                                    Créée le {formatDate(annonce.createdAt)}
                                    {annonce.expiresAt !== "" && " · Expire le " + formatDate(annonce.expiresAt)}
                                </Small>
                                <div className="flex gap-2">
                                    <IconButton icon="edit" label="Modifier l'annonce" onClick={() => startEdit(annonce)} />
                                    <IconButton icon="delete" label="Supprimer l'annonce" onClick={() => handleDelete(annonce)} />
                                </div>
                            </div>
                        </Card>
                    ))}
                </div>
            )}
        </div>
    );
}