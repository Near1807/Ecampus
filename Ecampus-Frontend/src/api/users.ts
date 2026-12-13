import { apiFetch } from "./client";
import { USE_MOCK } from "../config/mock";
import { MOCK_USER_NAMES } from "../data/mockUsers";
import { DEV_USER } from "../config/devUser";
import type { CurrentUser, UserRole } from "../types/user";

export interface RegisterRequest {
  firstname: string;
  lastname: string;
  mail: string;
  password: string;
}

export async function registerUser(data: RegisterRequest): Promise<void> {
  const res = await apiFetch("/api/users/register", {
    method: "POST", // par défaut fetch fait un GET
    headers: { "Content-Type": "application/json" }, // "je t'envoie du JSON"
    body: JSON.stringify(data), // objet JS → texte JSON
  });

  if (res.ok) return; // res.ok = vrai si le code est entre 200 et 299 (ici 201)
  if (res.status === 409)
    throw new Error("Un compte existe déjà avec ce mail.");
  if (res.status === 400)
    throw new Error("Certaines informations sont invalides.");
  else throw new Error("Erreur serveur, réessaie plus tard.");
}

/** « Prénom Nom » d'un utilisateur (GET /api/users/{id}, autorisé à soi-même et aux admins). */
export async function fetchUserName(id: string, signal?: AbortSignal): Promise<string> {
  if (USE_MOCK) return MOCK_USER_NAMES[id] ?? "Auteur inconnu";

  const res = await apiFetch(`/api/users/${id}`, { signal });
  if (!res.ok) throw new Error(`GET /api/users/${id} → ${res.status}`);
  const user = (await res.json()) as { firstname: string; lastname: string };
  return `${user.firstname} ${user.lastname}`;
}

/** L'utilisateur connecté, d'après le token (GET /api/users/me). */
export async function fetchMe(signal?: AbortSignal): Promise<CurrentUser> {
  if (USE_MOCK) return DEV_USER;

  const res = await apiFetch("/api/users/me", { signal });
  if (!res.ok) throw new Error(`GET /api/users/me → ${res.status}`);
  const me = (await res.json()) as CurrentUser; // le back renvoie aussi mail, statut… qu'on n'utilise pas
  return { id: me.id, firstname: me.firstname, lastname: me.lastname, role: me.role };
}

/** État d'un compte : un compte BLOQUE ne peut plus se connecter. */
export type UserStatus = "ACTIF" | "BLOQUE";

/** Un compte, tel que GET /api/users le renvoie (UserResponse du back). */
export interface UserSummary {
  id: string;
  firstname: string;
  lastname: string;
  mail: string;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
}

/** Une page de résultats (PageResponse du back). */
export interface UserPage {
  content: UserSummary[];
  page: number;
  totalPages: number;
  totalElements: number;
}

/** Liste des comptes (admins), filtrée et page par page. En mode démo : liste vide. */
export async function fetchUsers(
  params: { q?: string; role?: UserRole; page?: number },
  signal?: AbortSignal,
): Promise<UserPage> {
  if (USE_MOCK) return { content: [], page: 0, totalPages: 0, totalElements: 0 };

  const query = new URLSearchParams({ page: String(params.page ?? 0), size: "20" });
  if (params.q) query.set("q", params.q);
  if (params.role) query.set("role", params.role);
  const res = await apiFetch(`/api/users?${query}`, { signal });
  if (!res.ok) throw new Error(`GET /api/users → ${res.status}`);
  return (await res.json()) as UserPage;
}

/** Change le rôle d'un compte (USER ↔ ADMIN) et renvoie le compte mis à jour. */
export async function changerRole(id: string, role: UserRole): Promise<UserSummary> {
  const res = await apiFetch(`/api/users/${id}/role`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role }),
  });
  if (!res.ok) throw new Error(`PATCH /api/users/${id}/role → ${res.status}`);
  return (await res.json()) as UserSummary;
}

/** Bloque ou débloque un compte et renvoie le compte mis à jour. */
export async function changerStatut(id: string, status: UserStatus): Promise<UserSummary> {
  const res = await apiFetch(`/api/users/${id}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
  if (!res.ok) throw new Error(`PATCH /api/users/${id}/status → ${res.status}`);
  return (await res.json()) as UserSummary;
}
