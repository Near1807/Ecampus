import type { CurrentUser } from "../types/user";

/**
 * ⚠ TEMPORAIRE : utilisateur « connecté » (modo@modo.com, rôle ADMIN).
 * À remplacer par l'utilisateur du login quand il existera.
 */
export const DEV_USER: CurrentUser = {
  id: "634080b0-a129-49b0-90f1-bfd3d917cc4f",
  firstname: "Modo",
  lastname: "Modo",
  role: "ADMIN", // ← passe à "USER" pour tester la vue d'un étudiant
};

/** Gardé pour la page Conversations qui l'utilise encore. */
export const DEV_USER_ID = DEV_USER.id;
