import { useMemo, useState } from 'react'
import { supprimerAnnonceParAdmin } from '../api/annonces'
import { useAuth } from '../auth/AuthContext'
import { AdminDeletePanel } from '../components/detail/AdminDeletePanel'
import { AnnonceModal } from '../components/detail/AnnonceModal'
import { useAnnonces } from '../hooks/useAnnonces'
import { useSearchQuery } from '../hooks/useSearchQuery'
import { useIsMobile } from '../hooks/useIsMobile'
import { BoardPage } from '../pages/BoardPage'
import { MobileBoardPage } from '../pages/MobileBoardPage'
import { CREAM, DEFAULT_ACCENT, MONO } from '../theme/tokens'
import type { Annonce } from '../types/annonce'
import { isAdmin } from '../types/user'
import { withDerivedDetails } from '../utils/derivedDetails'
import { matchesSearch } from '../utils/search'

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
  const { annonces, setAnnonces, loading, error } = useAnnonces()
  const { user } = useAuth()
  // Texte de la barre de recherche (dans l'URL : /?q=...) et annonces qui y correspondent.
  const { query } = useSearchQuery()
  const visibles = useMemo(() => annonces.filter((a) => matchesSearch(a, query)), [annonces, query])
  // Annonce ouverte en grand, avec la position de sa carte (pour l'animation d'agrandissement).
  const [selected, setSelected] = useState<{ annonce: Annonce; rect: DOMRect } | null>(null)
  const open = (annonce: Annonce, rect: DOMRect) => setSelected({ annonce, rect })

  /** Un admin peut supprimer (avec motif) l'annonce de quelqu'un d'autre ; la sienne passe par Mes annonces. */
  const peutSupprimer = (annonce: Annonce) => isAdmin(user) && annonce.auteurId !== user?.id

  /** Envoie le motif à l'auteur, supprime l'annonce, puis la retire du tableau et ferme la fiche. */
  async function supprimer(annonce: Annonce, motif: string) {
    await supprimerAnnonceParAdmin(annonce.id, motif)
    setAnnonces((current) => current.filter((a) => a.id !== annonce.id))
    setSelected(null)
  }

  if (loading) return <Message>Chargement du tableau…</Message>
  if (error) return <Message>{`Impossible de charger les annonces (${error})`}</Message>
  if (annonces.length === 0) return <Message>Aucune annonce pour le moment</Message>
  // Sur mobile, on garde la page (et donc l'en-tête avec la recherche) : sinon impossible d'effacer la recherche.
  if (visibles.length === 0 && !isMobile) return <Message>{`Aucune annonce ne correspond à « ${query} »`}</Message>

  return (
    <>
      {isMobile ? (
        <MobileBoardPage annonces={visibles} accent={ACCENT} tilt={TILT} seed={LAYOUT_SEED} onOpen={open} />
      ) : (
        <BoardPage annonces={visibles} accent={ACCENT} tilt={TILT} seed={LAYOUT_SEED} onOpen={open} />
      )}
      {selected && (
        <AnnonceModal
          annonce={withDerivedDetails(selected.annonce)}
          accent={ACCENT}
          originRect={selected.rect}
          onClose={() => setSelected(null)}
          actions={
            peutSupprimer(selected.annonce) ? (
              <AdminDeletePanel onConfirm={(motif) => supprimer(selected.annonce, motif)} />
            ) : undefined
          }
        />
      )}
    </>
  )
}
