/** Miroir de model/UserRole.java. */
export type UserRole = "USER" | "ADMIN" | "SUPERADMIN";

/** L'utilisateur connecté (sous-ensemble de UserResponse du backend). */
export interface CurrentUser {
  id: string;
  firstname: string;
  lastname: string;
  role: UserRole;
}

/** Vrai si l'utilisateur peut modérer les annonces. */
export function isAdmin(user: CurrentUser | null): boolean {
  return user?.role === "ADMIN" || user?.role === "SUPERADMIN";
}
