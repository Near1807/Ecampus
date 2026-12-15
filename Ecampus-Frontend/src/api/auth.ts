/**
 * Authentification : login, vérification 2FA, stockage du jeton et appels authentifiés.
 *
 * Le jeton d'accès (JWT) est gardé dans localStorage : il est partagé entre les onglets et
 * survit à leur fermeture, jusqu'à son expiration. Il est envoyé dans l'en-tête
 * "Authorization: Bearer <jeton>" par authFetch et apiFetch.
 *
 * Les appels passent par trackedFetch : un serveur lent à se réveiller affiche un message d'attente.
 */

import { trackedFetch } from "./serverStatus";

const TOKEN_KEY = "ecampus.accessToken";

/** Réponse de POST /api/auth/login et /api/auth/2fa/verify (back : AuthDtos.LoginResponse). */
export interface LoginResponse {
  accessToken: string | null;
  mfaRequired: boolean;
  challengeToken: string | null;
}

/** Ce que renvoie GET /api/users/me (back : UserDtos.UserResponse). */
export interface CurrentUser {
  id: string;
  firstname: string;
  lastname: string;
  mail: string;
  role: "USER" | "ADMIN" | "SUPERADMIN";
  status: "ACTIF" | "BLOQUE";
  twoFactorEnabled: boolean;
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function setToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Stockage indisponible (navigation privée stricte...) : l'utilisateur devra se reconnecter.
  }
}

/** Déconnexion côté navigateur : le jeton est oublié. */
export function logout(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Rien à faire.
  }
}

/** Événement envoyé quand le back refuse le jeton (expiré ou invalide) : AuthContext déconnecte alors l'utilisateur. */
export const SESSION_EXPIRED_EVENT = "ecampus:session-expired";

/** Le back a refusé le jeton (401) : on l'oublie et on prévient l'application. */
export function expireSession(): void {
  logout();
  window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
}

/** Traduit une réponse d'erreur du login ou de la 2FA en message pour l'utilisateur. */
async function authError(res: Response, fallback401: string): Promise<Error> {
  if (res.status === 400) return new Error("Certaines informations sont invalides.");
  if (res.status === 401) return new Error(fallback401);
  if (res.status === 403) return new Error("Ce compte est bloqué.");
  if (res.status === 429) {
    // Le back précise la durée d'attente dans le champ "detail" (format ProblemDetail).
    const body = (await res.json().catch(() => null)) as { detail?: string } | null;
    return new Error(body?.detail ?? "Trop de tentatives. Réessaie plus tard.");
  }
  return new Error("Erreur serveur, réessaie plus tard.");
}

/** Enregistre le jeton d'accès s'il est présent, puis renvoie la réponse telle quelle. */
function keepToken(data: LoginResponse): LoginResponse {
  if (data.accessToken) setToken(data.accessToken);
  return data;
}

/**
 * Étape 1 du login. Si mfaRequired vaut true, appeler ensuite verify2fa avec challengeToken
 * et le code reçu ; sinon l'utilisateur est connecté.
 * Pas d'en-tête Authorization ici : un ancien jeton expiré ferait échouer la requête.
 */
export async function login(mail: string, password: string): Promise<LoginResponse> {
  logout();
  const res = await trackedFetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mail, password }),
  });
  if (!res.ok) throw await authError(res, "Adresse e-mail ou mot de passe incorrect");
  return keepToken((await res.json()) as LoginResponse);
}

/** Étape 2 du login (2FA) : échange le jeton de challenge et le code contre un jeton d'accès. */
export async function verify2fa(challengeToken: string, code: string): Promise<LoginResponse> {
  const res = await trackedFetch("/api/auth/2fa/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ challengeToken, code }),
  });
  if (!res.ok) throw await authError(res, "Code incorrect ou expiré");
  return keepToken((await res.json()) as LoginResponse);
}

/** Erreur levée quand l'utilisateur n'est pas (ou plus) connecté. */
export class NotAuthenticatedError extends Error {
  constructor() {
    super("Vous devez être connecté.");
    this.name = "NotAuthenticatedError";
  }
}

/**
 * fetch pour les routes protégées : ajoute "Authorization: Bearer <jeton>".
 * Sur un 401 (jeton absent, expiré ou invalide), la session est fermée (expireSession) et une
 * NotAuthenticatedError est levée : la page peut alors renvoyer vers /login.
 * Un 403 (connecté mais pas autorisé) est renvoyé tel quel à l'appelant.
 */
export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const token = getToken();
  if (!token) throw new NotAuthenticatedError();

  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  const res = await trackedFetch(input, { ...init, headers });

  if (res.status === 401) {
    expireSession();
    throw new NotAuthenticatedError();
  }
  return res;
}

/** L'utilisateur connecté (GET /api/users/me). */
export async function fetchMe(signal?: AbortSignal): Promise<CurrentUser> {
  const res = await authFetch("/api/users/me", { signal });
  if (!res.ok) throw new Error(`GET /api/users/me → ${res.status}`);
  return (await res.json()) as CurrentUser;
}
