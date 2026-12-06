import { apiFetch } from "./client";
import { USE_MOCK } from "../config/mock";
import { MOCK_USER_NAMES } from "../data/mockUsers";
import { DEV_USER } from "../config/devUser";
import type { CurrentUser } from "../types/user";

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
