import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { getToken, SESSION_EXPIRED_EVENT } from "../api/auth";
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
  const [loading, setLoading] = useState(USE_MOCK || getToken() !== null);

  // Au démarrage (une seule fois) : demande au back qui est connecté.
  useEffect(() => {
    if (!loading) return;
    const ctrl = new AbortController();
    fetchMe(ctrl.signal)
      .then((me) => setUser(me))
      // Token expiré ou invalide (401) : apiFetch l'a déjà oublié.
      // Autre erreur (serveur qui se réveille…) : on garde le token, un rechargement suffira.
      .catch(() => {})
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, []);

  // Le back a refusé le token en cours de navigation : plus personne n'est connecté.
  // RequireAuth renvoie alors vers le login (et revient ensuite à la page demandée).
  useEffect(() => {
    const onExpired = () => setUser(null);
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  return <AuthContext.Provider value={{ user, loading, setUser }}>{children}</AuthContext.Provider>;
}

/** Donne accès à l'utilisateur connecté depuis n'importe quel composant. */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth doit être utilisé à l'intérieur de <AuthProvider>");
  return ctx;
}
