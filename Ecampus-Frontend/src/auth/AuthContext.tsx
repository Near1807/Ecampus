import { createContext, useContext, useState, type ReactNode } from "react";
import { DEV_USER } from "../config/devUser";
import type { CurrentUser } from "../types/user";

interface AuthContextValue {
  user: CurrentUser | null; // null = personne n'est connecté
  setUser: (user: CurrentUser | null) => void; // utilisé plus tard par le login / logout
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Entoure l'application et partage l'utilisateur connecté avec tous les composants. */
export function AuthProvider({ children }: { children: ReactNode }) {
  // ⚠ TEMPORAIRE : on démarre avec l'utilisateur de dev. Avec le login, ce sera null au départ.
  const [user, setUser] = useState<CurrentUser | null>(DEV_USER);
  return <AuthContext.Provider value={{ user, setUser }}>{children}</AuthContext.Provider>;
}

/** Donne accès à l'utilisateur connecté depuis n'importe quel composant. */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth doit être utilisé à l'intérieur de <AuthProvider>");
  return ctx;
}
