import type { CSSProperties, ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { CREAM, MONO } from '../../theme/tokens'
import { BoardIcon, DocIcon, PlusIcon, ShieldIcon, UserIcon } from '../ui/icons'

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
}

/** Un onglet de la barre du bas : barre d'accent et texte clair quand c'est la page actuelle. */
function NavItem({ to, label, icon, accent }: NavItemProps) {
  return (
    <NavLink to={to} end={to === '/'} style={({ isActive }) => item(isActive)}>
      {({ isActive }) => (
        <>
          {isActive && (
            <span aria-hidden="true" style={{ position: 'absolute', top: 0, left: '50%', marginLeft: -14, width: 28, height: 3, background: accent }} />
          )}
          {icon}
          {label}
        </>
      )}
    </NavLink>
  )
}

/** Barre de navigation basse du mobile, avec bouton « Publier » central. */
export function MobileNav({ accent }: { accent: string }) {
  return (
    <nav aria-label="Navigation principale" style={{ position: 'relative', flex: '0 0 auto', height: 76, display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', alignItems: 'center', background: '#1F1813', borderTop: '1px solid rgba(255,244,226,.12)', zIndex: 6 }}>
      <NavItem to="/" label="Tableau" icon={<BoardIcon size={22} />} accent={accent} />
      <NavItem to="/mes-annonces" label="Mes annonces" icon={<DocIcon size={22} />} accent={accent} />
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <Link to="/mes-annonces" state={{ nouvelle: true }} aria-label="Publier une annonce" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 56, height: 56, marginTop: -26, border: '4px solid #16110D', borderRadius: '50%', background: accent, color: CREAM, boxShadow: '0 10px 18px -6px rgba(0,0,0,.6)', cursor: 'pointer' }}>
          <PlusIcon size={24} strokeWidth={2.4} />
        </Link>
      </div>
      <NavItem to="/conversations" label="Modération" icon={<ShieldIcon size={22} />} accent={accent} />
      <NavItem to="/login" label="Compte" icon={<UserIcon size={22} />} accent={accent} />
    </nav>
  )
}
