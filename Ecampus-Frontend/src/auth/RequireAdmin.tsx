import { Navigate, Outlet } from "react-router-dom";
import { isAdmin } from "../types/user";
import { useAuth } from "./AuthContext";

/** Laisse passer vers les routes enfants seulement si l'utilisateur est admin, sinon renvoie au tableau. */
export function RequireAdmin() {
  const { user } = useAuth();
  if (!isAdmin(user)) return <Navigate to="/" replace />;
  return <Outlet />; // <Outlet /> = « affiche la route enfant »
}
