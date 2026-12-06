import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { TOKEN_KEY } from "../api/client";
import { fetchMe } from "../api/users";
import { USE_MOCK } from "../config/mock";
import type { CurrentUser } from "../types/user";

interface AuthContextValue {
  user: CurrentUser | null; // null = personne n'est connecté
  /** Vrai tant qu'on ne sait pas encore qui est connecté (appel à /me en cours). */
  loading: boolean;
  setUser: (user: CurrentUser | null) => void; // utilisé plus tard par le login / logout
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Entoure l'application et partage l'utilisateur connecté avec tous les composants. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null);
  // Rien à charger s'il n'y a pas de token (sauf en mock, où l'utilisateur de dev est toujours là).
  const [loading, setLoading] = useState(USE_MOCK || localStorage.getItem(TOKEN_KEY) !== null);

  // Au démarrage (une seule fois) : demande au back qui est connecté.
  useEffect(() => {
    if (!loading) return;
    const ctrl = new AbortController();
    fetchMe(ctrl.signal)
      .then((me) => setUser(me))
      .catch(() => {
        // Token expiré ou invalide : on l'oublie, personne n'est connecté.
        if (!ctrl.signal.aborted) localStorage.removeItem(TOKEN_KEY);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, []);

  return <AuthContext.Provider value={{ user, loading, setUser }}>{children}</AuthContext.Provider>;
}

/** Donne accès à l'utilisateur connecté depuis n'importe quel composant. */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth doit être utilisé à l'intérieur de <AuthProvider>");
  return ctx;
}
