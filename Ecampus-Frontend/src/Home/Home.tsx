import { useMemo } from 'react'
import { matchesSearch } from '../utils/search'
import { useSearchQuery } from '../hooks/useSearchQuery'
import { useAnnonces } from '../hooks/useAnnonces'
import { useIsMobile } from '../hooks/useIsMobile'
import { BoardPage } from '../pages/BoardPage'
import { MobileBoardPage } from '../pages/MobileBoardPage'
import { CREAM, DEFAULT_ACCENT, MONO } from '../theme/tokens'
import "./Board.css";

/** Couleur d'accent et inclinaison des annonces (réglages du thème). */
const ACCENT = DEFAULT_ACCENT
const TILT = true
/** Disposition du tableau : 0 = ordre de préférence par défaut ; essaie 1, 2, 3… pour d'autres arrangements. */
const LAYOUT_SEED = 0

function Message({ children }: { children: string }) {
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#16110D', color: CREAM, fontFamily: MONO, fontSize: 14 }}>
      {children}
    </div>
  )
}

export default function Home() {
  const isMobile = useIsMobile(640)
  const { annonces, loading, error } = useAnnonces()
  const { query } = useSearchQuery()
  const visibles = useMemo(() => annonces.filter((a) => matchesSearch(a, query)), [annonces, query])

  if (loading) return <Message>Chargement du tableau…</Message>
  if (error) return <Message>{`Impossible de charger les annonces (${error})`}</Message>
  if (annonces.length === 0) return <Message>Aucune annonce pour le moment</Message>
  // Sur mobile, on garde la page (et donc l'en-tête avec la recherche) : sinon impossible d'effacer la recherche.
  if (visibles.length === 0 && !isMobile) return <Message>{`Aucune annonce ne correspond à « ${query} »`}</Message>

  return isMobile ? (
    <MobileBoardPage annonces={visibles} accent={ACCENT} tilt={TILT} seed={LAYOUT_SEED} />
  ) : (
    <BoardPage annonces={visibles} accent={ACCENT} tilt={TILT} seed={LAYOUT_SEED} />
  )
}
