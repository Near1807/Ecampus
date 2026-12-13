import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext";

/**
 * Laisse passer vers les routes enfants seulement si quelqu'un est connecté, sinon renvoie vers la page de login.
 * La page demandée est transmise au login (state.from) pour y revenir une fois connecté.
 */
export function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation(); // la page que l'utilisateur voulait ouvrir
  if (loading) return null; // on ne sait pas encore qui est connecté : on n'affiche rien
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />; // <Outlet /> = « affiche la route enfant »
}
