import { expireSession, getToken } from "./auth";
import { trackedFetch } from "./serverStatus";

/**
 * Comme fetch, mais ajoute le jeton de connexion (en-tête Authorization: Bearer …) s'il existe.
 * Le jeton est celui enregistré au login (voir getToken dans auth.ts).
 * Si le back refuse le jeton (401 : expiré ou invalide), la session est fermée : l'utilisateur
 * est renvoyé vers le login dès qu'il est sur une page réservée aux personnes connectées.
 * La réponse est renvoyée telle quelle : l'appelant gère l'erreur comme avant.
 * Passe par trackedFetch : un serveur lent à se réveiller affiche un message d'attente.
 */
export async function apiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = getToken();
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await trackedFetch(url, { ...init, headers });
  if (token && res.status === 401) expireSession();
  return res;
}
