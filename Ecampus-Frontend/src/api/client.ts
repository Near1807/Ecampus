import { getToken } from "./auth";

/**
 * Comme fetch, mais ajoute le jeton de connexion (en-tête Authorization: Bearer …) s'il existe.
 * Le jeton est celui enregistré au login (voir getToken dans auth.ts).
 */
export function apiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = getToken();
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(url, { ...init, headers });
}
