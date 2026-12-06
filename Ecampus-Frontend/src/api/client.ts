/** Clé sous laquelle le token de connexion est rangé (la future page Login l'y mettra). */
export const TOKEN_KEY = "ecampus.token";

/**
 * Comme fetch, mais ajoute le token de connexion (en-tête Authorization: Bearer …) s'il existe.
 * ⚠ Hypothèse : le back utilisera un JWT en Bearer (SecurityConfig est STATELESS). À adapter sinon.
 */
export function apiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = localStorage.getItem(TOKEN_KEY);
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(url, { ...init, headers });
}
