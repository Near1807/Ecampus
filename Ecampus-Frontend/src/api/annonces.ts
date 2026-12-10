import type { Annonce, ValidationStatus } from "../types/annonce";
import { MOCK_ANNONCES } from "../data/mockAnnonces";
import { USE_MOCK } from "../config/mock";
import { fromApi } from "./annonceMapper";

export async function fetchAnnonces(signal?: AbortSignal): Promise<Annonce[]> {
  // Comme la vraie route /valide : seulement les annonces validées.
  if (USE_MOCK) return MOCK_ANNONCES.filter((a) => a.validationStatus === "VALIDE");

  const res = await fetch("/api/annonces/valide", { signal });
  if (!res.ok) throw new Error(`GET /api/annonces/valide → ${res.status}`);
  return ((await res.json()) as Annonce[]).map(fromApi);
}

/** Toutes les annonces, quel que soit leur statut (réservé aux admins). */
export async function fetchAllAnnonces(signal?: AbortSignal): Promise<Annonce[]> {
  if (USE_MOCK) return [...MOCK_ANNONCES];

  const res = await fetch("/api/annonces", { signal });
  if (!res.ok) throw new Error(`GET /api/annonces → ${res.status}`);
  return ((await res.json()) as Annonce[]).map(fromApi);
}

/** Passe une annonce au statut VALIDE et renvoie l'annonce mise à jour. */
export async function validerAnnonce(id: string): Promise<Annonce> {
  if (USE_MOCK) return changerStatutMock(id, "VALIDE");

  const res = await fetch(`/api/annonces/${id}/valider`, { method: "PATCH" });
  if (!res.ok) throw new Error(`PATCH /valider → ${res.status}`);
  return (await res.json()) as Annonce;
}

/** Passe une annonce au statut DECLINE et renvoie l'annonce mise à jour. */
export async function declinerAnnonce(id: string): Promise<Annonce> {
  if (USE_MOCK) return changerStatutMock(id, "DECLINE");

  const res = await fetch(`/api/annonces/${id}/decliner`, { method: "PATCH" });
  if (!res.ok) throw new Error(`PATCH /decliner → ${res.status}`);
  return (await res.json()) as Annonce;
}

/** Imite le back : change le statut dans les données de démo (jusqu'au rechargement de la page). */
function changerStatutMock(id: string, validationStatus: ValidationStatus): Annonce {
  const index = MOCK_ANNONCES.findIndex((a) => a.id === id);
  if (index === -1) throw new Error("Annonce introuvable");
  MOCK_ANNONCES[index] = { ...MOCK_ANNONCES[index], validationStatus };
  return MOCK_ANNONCES[index];
}
