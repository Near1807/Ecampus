import { apiFetch } from "./client";
import { USE_MOCK } from "../config/mock";
import type { Annonce } from "../types/annonce";

/** Une image d'annonce, telle que le back la renvoie. */
export interface AnnonceImage {
  id: string;
  annonceId: string;
  /** Chemin du fichier dans le bucket Supabase (ex. "<annonceId>/<uuid>.jpg"). */
  storagePath: string;
  /** Adresse publique à mettre dans un <img src>. */
  url: string;
  createdAt: string;
}

/** En mock : les images « envoyées », gardées en mémoire jusqu'au rechargement de la page. */
const MOCK_IMAGES: AnnonceImage[] = [];

/**
 * Envoie une image pour une annonce (réservé à son auteur et aux admins).
 * Le back accepte JPEG, PNG et WebP, 10 Mo maximum.
 *
 * @param annonceId - L'annonce à laquelle rattacher l'image (elle doit déjà exister).
 * @param file - Le fichier choisi par l'utilisateur.
 * @returns L'image enregistrée, avec son adresse publique.
 */
export async function uploadImage(annonceId: string, file: File): Promise<AnnonceImage> {
  if (USE_MOCK) {
    const image: AnnonceImage = {
      id: crypto.randomUUID(),
      annonceId,
      storagePath: `${annonceId}/${file.name}`,
      url: URL.createObjectURL(file),
      createdAt: new Date().toISOString(),
    };
    MOCK_IMAGES.push(image);
    return image;
  }

  // FormData = envoi « multipart » : le nom "file" doit correspondre à @RequestPart("file") côté back.
  const body = new FormData();
  body.append("file", file);

  // ⚠ Pas de Content-Type ici : le navigateur le met lui-même, avec la « boundary » du multipart.
  const res = await apiFetch(`/api/annonces/${annonceId}/images`, { method: "POST", body });
  if (!res.ok) throw new Error(`POST /api/annonces/${annonceId}/images → ${res.status}`);
  return (await res.json()) as AnnonceImage;
}

/** Les images d'une annonce, de la plus ancienne à la plus récente. */
export async function fetchImages(annonceId: string, signal?: AbortSignal): Promise<AnnonceImage[]> {
  if (USE_MOCK) return MOCK_IMAGES.filter((image) => image.annonceId === annonceId);

  const res = await apiFetch(`/api/annonces/${annonceId}/images`, { signal });
  if (!res.ok) throw new Error(`GET /api/annonces/${annonceId}/images → ${res.status}`);
  return (await res.json()) as AnnonceImage[];
}

/**
 * Le back ne renvoie pas les images avec l'annonce : on les demande à part, en parallèle,
 * et on met la première dans details.imageUrl (lue par les cartes du tableau et la fiche détaillée).
 * Si les images d'une annonce ne se chargent pas, elle reste simplement sans image.
 */
export async function withFirstImage(annonces: Annonce[], signal: AbortSignal): Promise<Annonce[]> {
  return Promise.all(
    annonces.map(async (annonce) => {
      if (annonce.details?.imageUrl) return annonce; // déjà une image (données de test)
      try {
        const images = await fetchImages(annonce.id, signal);
        if (images.length === 0) return annonce;
        return { ...annonce, details: { ...annonce.details, imageUrl: images[0].url } };
      } catch {
        return annonce;
      }
    }),
  );
}

/** Supprime une image (fichier du bucket + ligne en base), réservé à l'auteur et aux admins. */
export async function deleteImage(imageId: string): Promise<void> {
  if (USE_MOCK) {
    const index = MOCK_IMAGES.findIndex((image) => image.id === imageId);
    if (index !== -1) {
      URL.revokeObjectURL(MOCK_IMAGES[index].url);
      MOCK_IMAGES.splice(index, 1);
    }
    return;
  }

  const res = await apiFetch(`/api/images/${imageId}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`DELETE /api/images/${imageId} → ${res.status}`);
}
