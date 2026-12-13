import { useState } from 'react'
import { ANTON, CREAM, MONO } from '../../theme/tokens'
import { formatDateShort } from '../../utils/date'
import { CloseIcon, SearchIcon } from '../ui/icons'
import { Link } from 'react-router-dom'
import { useSearchQuery } from '../../hooks/useSearchQuery'

export function MobileHeader({ accent }: { accent: string }) {
  const { query, setQuery } = useSearchQuery()
  // Ouvert d'office si une recherche est déjà en cours (ex. après F5).
  const [searchOpen, setSearchOpen] = useState(query !== '')

  function closeSearch() {
    setQuery('')
    setSearchOpen(false)
  }

  return (
    <header style={{ flex: '0 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, height: 60, padding: '8px 16px' }}>
      {searchOpen ? (
        <input
          type="search"
          aria-label="Rechercher une annonce"
          placeholder="Rechercher une annonce…"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ flex: 1, minWidth: 0, height: 44, padding: '0 16px', background: 'rgba(255,244,226,.07)', border: '1px solid rgba(255,244,226,.22)', borderRadius: 999, color: CREAM, fontFamily: MONO, fontSize: 13 }}
        />
      ) : (
        <Link to="/" style={{ display: 'flex', flexDirection: 'column', gap: 2, textDecoration: 'none', color: CREAM }}>
          <span style={{ fontFamily: ANTON, fontSize: 26, lineHeight: 1, letterSpacing: '.01em' }}>
            E<span style={{ color: accent }}>-</span>camarade
          </span>
          <span style={{ fontFamily: MONO, fontSize: 10.5, letterSpacing: '.04em', color: 'rgba(255,244,226,.68)' }}>{formatDateShort()}</span>
        </Link>
      )}
      <button
        type="button"
        aria-label={searchOpen ? 'Fermer la recherche' : 'Rechercher une annonce'}
        aria-expanded={searchOpen}
        onClick={searchOpen ? closeSearch : () => setSearchOpen(true)}
        style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 44, height: 44, borderRadius: '50%', background: 'rgba(255,244,226,.07)', border: '1px solid rgba(255,244,226,.22)', color: CREAM, cursor: 'pointer' }}
      >
        {searchOpen ? <CloseIcon /> : <SearchIcon />}
      </button>
    </header>
  )
}
