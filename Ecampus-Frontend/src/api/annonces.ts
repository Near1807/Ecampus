import type { Annonce } from "../types/annonce";
import { MOCK_ANNONCES } from "../data/mockAnnonces";

/**
 * Mode démo : actif tant que VITE_USE_MOCK n'est pas défini à 'false'.
 * Pour brancher le backend : créer .env.local avec VITE_USE_MOCK=false
 * (les appels /api/* sont proxyfiés vers Spring Boot par vite.config.ts et nginx.conf).
 */
const USE_MOCK = import.meta.env.VITE_USE_MOCK !== "false";

export async function fetchAnnonces(signal?: AbortSignal): Promise<Annonce[]> {
  if (USE_MOCK) return MOCK_ANNONCES;

  const res = await fetch("/api/annonces/valide", { signal });
  if (!res.ok) throw new Error(`GET /api/annonces/valide → ${res.status}`);
  return (await res.json()) as Annonce[];
}
