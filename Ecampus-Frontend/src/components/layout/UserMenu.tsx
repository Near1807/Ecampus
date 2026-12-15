import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link, useNavigate } from "react-router-dom";
import { logout } from "../../api/auth";
import { useAuth } from "../../auth/AuthContext";
import { isAdmin } from "../../types/user";
import { CREAM, MONO } from "../../theme/tokens";
import { UserIcon } from "../ui/icons";

/** Vert = connecté, gris = déconnecté. */
const GREEN = "#2F8A62";
const GREY = "#6E665F";

interface UserMenuProps {
  /**
   * "topbar" : rond de 44 px, le menu s'ouvre vers le bas.
   * "mobile" : onglet « Compte » de la barre du bas, le menu s'ouvre vers le haut.
   */
  variant: "topbar" | "mobile";
}

/** Une ligne du menu (lien ou bouton) : même allure pour toutes. */
const menuItem: CSSProperties = {
  display: "block",
  width: "100%",
  padding: "10px 16px",
  border: 0,
  background: "none",
  color: CREAM,
  fontFamily: MONO,
  fontSize: 13,
  textAlign: "left",
  textDecoration: "none",
  cursor: "pointer",
};

/** Style du déclencheur (lien ou bouton), selon l'endroit et l'état de connexion. */
function triggerStyle(variant: UserMenuProps["variant"], connected: boolean): CSSProperties {
  const color = connected ? GREEN : GREY;
  if (variant === "topbar") {
    return {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
      width: 44,
      height: 44,
      padding: 0,
      lineHeight: 0,
      borderRadius: "50%",
      background: color,
      border: "1px solid rgba(255,244,226,.22)",
      color: CREAM,
      textDecoration: "none",
      cursor: "pointer",
    };
  }
  // Même allure que les autres onglets de MobileNav, mais l'icône prend la couleur d'état.
  return {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    width: "100%",
    height: "100%",
    padding: 0,
    border: 0,
    background: "none",
    textDecoration: "none",
    whiteSpace: "nowrap",
    fontFamily: MONO,
    fontSize: 10,
    color: "rgba(255,244,226,.65)",
    cursor: "pointer",
  };
}

/** Contenu du déclencheur : l'icône seule (topbar) ou l'icône colorée + « Compte » (mobile). */
function TriggerContent({ variant, connected }: { variant: UserMenuProps["variant"]; connected: boolean }) {
  if (variant === "topbar") return <UserIcon />;
  return (
    <>
      <span style={{ display: "inline-flex", color: connected ? GREEN : GREY }}>
        <UserIcon size={22} />
      </span>
      Compte
    </>
  );
}

/**
 * Icône utilisateur.
 * - Déconnecté : icône grise, mène à la page de login.
 * - Connecté : icône verte, ouvre un mini menu (qui est connecté + bouton « Se déconnecter »).
 *   Le menu se ferme au clic à l'extérieur ou avec Échap.
 */
export function UserMenu({ variant }: UserMenuProps) {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null); // tout le composant (bouton + menu)
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Pendant que le menu est ouvert : on écoute les clics ailleurs et la touche Échap.
  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus(); // on rend le focus au bouton (accessibilité clavier)
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    // Nettoyage : on retire les écouteurs quand le menu se ferme.
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function handleLogout() {
    logout(); // oublie le jeton
    setUser(null); // prévient toute l'app : l'icône repasse en gris, les routes protégées se ferment
    setOpen(false);
    navigate("/", { replace: true });
  }

  // Déconnecté : simple lien vers la page de login.
  if (!user) {
    return (
      <Link to="/login" aria-label="Se connecter" style={triggerStyle(variant, false)}>
        <TriggerContent variant={variant} connected={false} />
      </Link>
    );
  }

  const menuPosition: CSSProperties =
    variant === "topbar" ? { top: "calc(100% + 8px)", right: 0 } : { bottom: "calc(100% + 8px)", right: 8 };

  return (
    <div
      ref={wrapperRef}
      style={{ position: "relative", ...(variant === "mobile" ? { height: "100%" } : { flexShrink: 0 }) }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Mon compte (${user.firstname} ${user.lastname})`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        style={triggerStyle(variant, true)}
      >
        <TriggerContent variant={variant} connected />
      </button>

      {open && (
        <div
          role="menu"
          style={{
            position: "absolute",
            ...menuPosition,
            zIndex: 20,
            minWidth: 220,
            padding: "8px 0",
            background: "#1F1813",
            border: "1px solid rgba(255,244,226,.15)",
            borderRadius: 12,
            boxShadow: "0 12px 24px -8px rgba(0,0,0,.6)",
            fontFamily: MONO,
            color: CREAM,
            textAlign: "left",
            lineHeight: 1.4,
          }}
        >
          <div style={{ padding: "6px 16px 10px" }}>
            <div style={{ fontSize: 10, letterSpacing: ".08em", textTransform: "uppercase", color: "rgba(255,244,226,.6)" }}>
              Connecté en tant que
            </div>
            <div style={{ fontSize: 14, fontWeight: 600, marginTop: 2 }}>
              {user.firstname} {user.lastname}
            </div>
            {isAdmin(user) && (
              <span
                style={{
                  display: "inline-block",
                  marginTop: 6,
                  fontSize: 10,
                  letterSpacing: ".08em",
                  textTransform: "uppercase",
                  padding: "2px 6px",
                  borderRadius: 3,
                  background: "rgba(255,244,226,.12)",
                }}
              >
                Admin
              </span>
            )}
          </div>
          <div style={{ height: 1, background: "rgba(255,244,226,.12)" }} />
          {/* Mobile : la barre du bas montre « Administration » à la place de « Discussions » pour un admin,
              et n'a pas de place pour « Utilisateurs » : on les met ici. */}
          {variant === "mobile" && isAdmin(user) && (
            <>
              <Link to="/conversations" role="menuitem" onClick={() => setOpen(false)} style={menuItem}>
                Discussions
              </Link>
              <Link to="/utilisateurs" role="menuitem" onClick={() => setOpen(false)} style={menuItem}>
                Utilisateurs
              </Link>
              <div style={{ height: 1, background: "rgba(255,244,226,.12)" }} />
            </>
          )}
          <button type="button" role="menuitem" onClick={handleLogout} style={menuItem}>
            Se déconnecter
          </button>
        </div>
      )}
    </div>
  );
}
