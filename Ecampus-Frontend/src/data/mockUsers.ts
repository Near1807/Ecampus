import { DEV_USER } from "../config/devUser";

/** Noms des auteurs des annonces de démo (mode mock), dont l'utilisateur de dev. */
export const MOCK_USER_NAMES: Record<string, string> = {
  [DEV_USER.id]: `${DEV_USER.firstname} ${DEV_USER.lastname}`,
  "mock-user-julie": "Julie Martin",
  "mock-user-lucas": "Lucas Dubois",
  "mock-user-marc": "Marc Janssens",
};
