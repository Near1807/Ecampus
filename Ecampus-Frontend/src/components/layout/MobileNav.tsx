import type { CSSProperties, ReactNode } from 'react'
import { CREAM, MONO } from '../../theme/tokens'
import { BoardIcon, ChatIcon, DocIcon, PlusIcon, ShieldIcon } from '../ui/icons'
import { UserMenu } from './UserMenu'
import { useAuth } from '../../auth/AuthContext'
import { isAdmin } from '../../types/user'
import { Link, NavLink } from 'react-router-dom'

const item = (active: boolean): CSSProperties => ({
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 4,
  height: '100%',
  textDecoration: 'none',
  whiteSpace: 'nowrap',
  fontFamily: MONO,
  fontSize: 10,
  color: active ? CREAM : 'rgba(255,244,226,.65)',
})

interface NavItemProps {
  to: string
  label: string
  icon: ReactNode
  accent: string
  /** Petit texte affiché en pastille sur l'icône (ex. « Admin »). */
  badge?: string
  /** Resserre les lettres du libellé, pour un mot long qui dépasserait de l'onglet (ex. « Administration »). */
  tight?: boolean
}

/** Un onglet de la barre du bas : barre d'accent et texte clair quand c'est la page actuelle. */
function NavItem({ to, label, icon, accent, badge, tight = false }: NavItemProps) {
  return (
    <NavLink to={to} end={to === '/'} style={({ isActive }) => item(isActive)}>
      {({ isActive }) => (
        <>
          {isActive && (
            <span aria-hidden="true" style={{ position: 'absolute', top: 0, left: '50%', marginLeft: -14, width: 28, height: 3, background: accent }} />
          )}
          <span style={{ position: 'relative', display: 'inline-flex' }}>
            {icon}
            {badge && (
              <span style={{ position: 'absolute', top: -6, left: '60%', fontSize: 8, letterSpacing: '.06em', textTransform: 'uppercase', padding: '1px 4px', borderRadius: 3, background: accent, color: CREAM }}>
                {badge}
              </span>
            )}
          </span>
          <span style={tight ? { letterSpacing: '-0.05em' } : undefined}>{label}</span>
        </>
      )}
    </NavLink>
  )
}

/**
 * Barre de navigation basse du mobile, avec bouton « Publier » central.
 * Elle prend sa propre place en bas d'AppLayout (pas de position absolue) : les pages ne passent plus dessous.
 * Sur iPhone, la marge `safe-area-inset-bottom` la garde au-dessus du trait d'accueil du système.
 */
export function MobileNav({ accent }: { accent: string }) {
  const { user } = useAuth()
  return (
    <nav aria-label="Navigation principale" style={{ position: 'relative', flex: '0 0 auto', boxSizing: 'border-box', height: 'calc(76px + env(safe-area-inset-bottom))', paddingBottom: 'env(safe-area-inset-bottom)', display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', alignItems: 'center', background: '#1F1813', borderTop: '1px solid rgba(255,244,226,.12)', zIndex: 6 }}>
      <NavItem to="/" label="Tableau" icon={<BoardIcon size={22} />} accent={accent} />
      <NavItem to="/mes-annonces" label="Mes annonces" icon={<DocIcon size={22} />} accent={accent} />
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        {/* state.nouvelle : demande à Mes annonces d'ouvrir le formulaire, comme le bouton de la TopBar. */}
        <Link to="/mes-annonces" state={{ nouvelle: true }} aria-label="Publier une annonce" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', width: 56, height: 56, marginTop: -26, border: '4px solid #16110D', borderRadius: '50%', background: accent, color: CREAM, boxShadow: '0 10px 18px -6px rgba(0,0,0,.6)', cursor: 'pointer', textDecoration: 'none' }}>
          <PlusIcon size={24} strokeWidth={2.4} />
        </Link>
      </div>
      {isAdmin(user) ? (
        <NavItem to="/administration" label="Administration" tight icon={<ShieldIcon size={22} />} accent={accent} />
      ) : (
        <NavItem to="/conversations" label="Discussions" icon={<ChatIcon size={22} />} accent={accent} />
      )}
      <UserMenu variant="mobile" />
    </nav>
  )
}
