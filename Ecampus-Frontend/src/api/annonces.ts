import { apiFetch } from "./client";
import type { Annonce, Categorie, NiveauPriorite, ValidationStatus } from "../types/annonce";
import { DEV_USER_ID } from "../config/devUser";
import { MOCK_ANNONCES } from "../data/mockAnnonces";
import { USE_MOCK } from "../config/mock";

export async function fetchAnnonces(signal?: AbortSignal): Promise<Annonce[]> {
  // Comme la vraie route /valide : seulement les annonces validées.
  if (USE_MOCK) return MOCK_ANNONCES.filter((a) => a.validationStatus === "VALIDE");

  const res = await apiFetch("/api/annonces/valide", { signal });
  if (!res.ok) throw new Error(`GET /api/annonces/valide → ${res.status}`);
  return (await res.json()) as Annonce[];
}

/** Toutes les annonces, quel que soit leur statut (réservé aux admins). */
export async function fetchAllAnnonces(signal?: AbortSignal): Promise<Annonce[]> {
  if (USE_MOCK) return [...MOCK_ANNONCES];

  const res = await apiFetch("/api/annonces", { signal });
  if (!res.ok) throw new Error(`GET /api/annonces → ${res.status}`);
  return (await res.json()) as Annonce[];
}

/** Passe une annonce au statut VALIDE avec l'importance choisie par l'admin, et renvoie l'annonce mise à jour. */
export async function validerAnnonce(id: string, niveauPriorite: NiveauPriorite): Promise<Annonce> {
  if (USE_MOCK) return changerStatutMock(id, "VALIDE", niveauPriorite);

  const res = await apiFetch(`/api/annonces/${id}/valider`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ niveauPriorite }),
  });
  if (!res.ok) throw new Error(`PATCH /valider → ${res.status}`);
  return (await res.json()) as Annonce;
}

/** Change l'importance d'une annonce (admin), quel que soit son statut, et renvoie l'annonce mise à jour. */
export async function changerPriorite(id: string, niveauPriorite: NiveauPriorite): Promise<Annonce> {
  if (USE_MOCK) {
    const current = MOCK_ANNONCES.find((a) => a.id === id);
    if (!current) throw new Error("Annonce introuvable");
    return changerStatutMock(id, current.validationStatus, niveauPriorite);
  }

  const res = await apiFetch(`/api/annonces/${id}/priorite`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ niveauPriorite }),
  });
  if (!res.ok) throw new Error(`PATCH /priorite → ${res.status}`);
  return (await res.json()) as Annonce;
}

/** Prénom et mail de l'auteur d'un objet trouvé ou à donner validé (connecté uniquement). */
export async function fetchContactAuteur(id: string): Promise<{ prenom: string; mail: string }> {
  if (USE_MOCK) return { prenom: "Auteur", mail: "auteur@example.com" };

  const res = await apiFetch(`/api/annonces/${id}/contact`);
  if (!res.ok) throw new Error(`GET /api/annonces/${id}/contact → ${res.status}`);
  return (await res.json()) as { prenom: string; mail: string };
}

/** Remet une annonce validée ou refusée en attente (admin) et renvoie l'annonce mise à jour. */
export async function remettreEnAttente(id: string): Promise<Annonce> {
  if (USE_MOCK) return changerStatutMock(id, "EN_ATTENTE", "STANDARD");

  const res = await apiFetch(`/api/annonces/${id}/remettre-en-attente`, { method: "PATCH" });
  if (!res.ok) throw new Error(`PATCH /remettre-en-attente → ${res.status}`);
  return (await res.json()) as Annonce;
}

/** Passe une annonce au statut DECLINE et renvoie l'annonce mise à jour. */
export async function declinerAnnonce(id: string): Promise<Annonce> {
  if (USE_MOCK) return changerStatutMock(id, "DECLINE");

  const res = await apiFetch(`/api/annonces/${id}/decliner`, { method: "PATCH" });
  if (!res.ok) throw new Error(`PATCH /decliner → ${res.status}`);
  return (await res.json()) as Annonce;
}

/** Imite le back : change le statut dans les données de démo (jusqu'au rechargement de la page). */
function changerStatutMock(id: string, validationStatus: ValidationStatus, niveauPriorite?: NiveauPriorite): Annonce {
  const index = MOCK_ANNONCES.findIndex((a) => a.id === id);
  if (index === -1) throw new Error("Annonce introuvable");
  const current = MOCK_ANNONCES[index];
  MOCK_ANNONCES[index] = { ...current, validationStatus, niveauPriorite: niveauPriorite ?? current.niveauPriorite };
  return MOCK_ANNONCES[index];
}

/** Ce que le front envoie pour créer ou modifier une annonce (le back remplit auteur, statut et dates). */
export interface AnnonceInput {
  categorie: Categorie;
  templateId: number;
  titre: string;
  descriptionCourte: string | null;
  descriptionLongue: string;
  /** Date complète ISO (ex. 2026-12-05T18:00:00.000Z), ou null. */
  eventDate: string | null;
  expiresAt: string | null;
  /** Lien facultatif, http(s) uniquement (vérifié par le back et la base). */
  lien: string | null;
}

/** Les annonces de l'utilisateur connecté, tous statuts confondus. */
export async function fetchMesAnnonces(signal?: AbortSignal): Promise<Annonce[]> {
  // ⚠ En mock, « l'utilisateur connecté » est DEV_USER (le back, lui, le lit dans le token).
  if (USE_MOCK) return MOCK_ANNONCES.filter((a) => a.auteurId === DEV_USER_ID);

  const res = await apiFetch("/api/annonces/me", { signal });
  if (!res.ok) throw new Error(`GET /api/annonces/me → ${res.status}`);
  return (await res.json()) as Annonce[];
}

/** Crée une annonce (elle part en attente de modération) et renvoie l'annonce créée. */
export async function createAnnonce(input: AnnonceInput): Promise<Annonce> {
  if (USE_MOCK) {
    const created: Annonce = {
      ...input,
      id: crypto.randomUUID(),
      auteurId: DEV_USER_ID,
      niveauPriorite: "STANDARD",
      validationStatus: "EN_ATTENTE",
      createdAt: new Date().toISOString(),
    };
    MOCK_ANNONCES.push(created);
    return created;
  }

  const res = await apiFetch("/api/annonces", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(`POST /api/annonces → ${res.status}`);
  return (await res.json()) as Annonce;
}

/** Modifie une annonce (elle repasse en attente de modération) et renvoie l'annonce modifiée. */
export async function updateAnnonce(id: string, input: AnnonceInput): Promise<Annonce> {
  if (USE_MOCK) {
    const index = MOCK_ANNONCES.findIndex((a) => a.id === id);
    if (index === -1) throw new Error("Annonce introuvable");
    MOCK_ANNONCES[index] = { ...MOCK_ANNONCES[index], ...input, validationStatus: "EN_ATTENTE" };
    return MOCK_ANNONCES[index];
  }

  const res = await apiFetch(`/api/annonces/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(`PUT /api/annonces/${id} → ${res.status}`);
  return (await res.json()) as Annonce;
}

/** Supprime une annonce (autorisé à son auteur et aux admins). */
/**
 * Suppression par un admin : le motif est envoyé à l'auteur dans la messagerie, puis l'annonce
 * est supprimée (les deux en une seule opération côté back).
 */
export async function supprimerAnnonceParAdmin(id: string, motif: string): Promise<void> {
  if (USE_MOCK) {
    const index = MOCK_ANNONCES.findIndex((a) => a.id === id);
    if (index !== -1) MOCK_ANNONCES.splice(index, 1);
    return;
  }

  const res = await apiFetch(`/api/annonces/${id}/supprimer`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ motif }),
  });
  if (!res.ok) throw new Error(`POST /api/annonces/${id}/supprimer → ${res.status}`);
}

/** Suppression par l'auteur de sa propre annonce. */
export async function deleteAnnonce(id: string): Promise<void> {
  if (USE_MOCK) {
    const index = MOCK_ANNONCES.findIndex((a) => a.id === id);
    if (index !== -1) MOCK_ANNONCES.splice(index, 1);
    return;
  }

  const res = await apiFetch(`/api/annonces/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`DELETE /api/annonces/${id} → ${res.status}`);
}
