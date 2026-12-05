import type { CSSProperties, ReactNode } from 'react'
import { CREAM, MONO } from '../../theme/tokens'
import { BoardIcon, ChatIcon, DocIcon, PlusIcon, ShieldIcon, UserIcon } from '../ui/icons'
import { useAuth } from '../../auth/AuthContext'
import { isAdmin } from '../../types/user'
import { NavLink } from 'react-router-dom'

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
}

/** Un onglet de la barre du bas : barre d'accent et texte clair quand c'est la page actuelle. */
function NavItem({ to, label, icon, accent, badge }: NavItemProps) {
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
          {label}
        </>
      )}
    </NavLink>
  )
}

/** Barre de navigation basse du mobile, avec bouton « Publier » central. */
export function MobileNav({ accent }: { accent: string }) {
  const { user } = useAuth()
  return (
    <nav aria-label="Navigation principale" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 76, display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', alignItems: 'center', background: '#1F1813', borderTop: '1px solid rgba(255,244,226,.12)', zIndex: 6 }}>
      <a href="#" aria-current="page" style={item(true)}>
        <span aria-hidden="true" style={{ position: 'absolute', top: 0, left: '50%', marginLeft: -14, width: 28, height: 3, background: accent }} />
        <BoardIcon size={22} />
        Tableau
      </a>
      <a href="#" style={item(false)}>
        <DocIcon size={22} />
        Mes annonces
      </a>
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <button type="button" aria-label="Publier une annonce" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 56, height: 56, marginTop: -26, border: '4px solid #16110D', borderRadius: '50%', background: accent, color: CREAM, boxShadow: '0 10px 18px -6px rgba(0,0,0,.6)', cursor: 'pointer' }}>
          <PlusIcon size={24} strokeWidth={2.4} />
        </button>
      </div>
      {isAdmin(user) ? (
        <NavItem to="/administration" label="Modération" icon={<ShieldIcon size={22} />} accent={accent} />
      ) : (
        <NavItem to="/conversations" label="Messages" icon={<ChatIcon size={22} />} accent={accent} />
      )}
      <NavItem to="/login" label="Compte" icon={<UserIcon size={22} />} accent={accent} badge={isAdmin(user) ? 'Admin' : undefined} />
    </nav>
  )
}
