import { getToken } from "./auth";
import { trackedFetch } from "./serverStatus";

/**
 * Comme fetch, mais ajoute le jeton de connexion (en-tête Authorization: Bearer …) s'il existe.
 * Le jeton est celui enregistré au login (voir getToken dans auth.ts).
 * Passe par trackedFetch : un serveur lent à se réveiller affiche un message d'attente.
 */
export function apiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = getToken();
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return trackedFetch(url, { ...init, headers });
}
