import { useState } from 'react'
import { AnnonceModal } from '../components/detail/AnnonceModal'
import { useAnnonces } from '../hooks/useAnnonces'
import { useIsMobile } from '../hooks/useIsMobile'
import { BoardPage } from '../pages/BoardPage'
import { MobileBoardPage } from '../pages/MobileBoardPage'
import { CREAM, DEFAULT_ACCENT, MONO } from '../theme/tokens'
import type { Annonce } from '../types/annonce'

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

export default function App() {
  const isMobile = useIsMobile(640)
  const { annonces, loading, error } = useAnnonces()
  // Annonce ouverte en grand, avec la position de sa carte (pour l'animation d'agrandissement).
  const [selected, setSelected] = useState<{ annonce: Annonce; rect: DOMRect } | null>(null)
  const open = (annonce: Annonce, rect: DOMRect) => setSelected({ annonce, rect })

  if (loading) return <Message>Chargement du tableau…</Message>
  if (error) return <Message>{`Impossible de charger les annonces (${error})`}</Message>

  return (
    <>
      {isMobile ? (
        <MobileBoardPage annonces={annonces} accent={ACCENT} tilt={TILT} seed={LAYOUT_SEED} onOpen={open} />
      ) : (
        <BoardPage annonces={annonces} accent={ACCENT} tilt={TILT} seed={LAYOUT_SEED} onOpen={open} />
      )}
      {selected && (
        <AnnonceModal
          annonce={selected.annonce}
          accent={ACCENT}
          originRect={selected.rect}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  )
}
