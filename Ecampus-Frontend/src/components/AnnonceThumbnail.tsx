import { DESKTOP_SHAPES, shapesFor } from '../layout/shapes'
import { DEFAULT_ACCENT } from '../theme/tokens'
import type { Annonce } from '../types/annonce'
import { BoardItem, type OpenHandler } from './BoardItem'

/* Taille d'une case du tableau desktop (voir BoardPage : 6 colonnes, lignes de 104 px, 22 px d'écart). */
const COL = 196
const ROW = 104
const GAP = 22

/* Place maximale prise par défaut par la carte réduite. */
const MAX_W = 200
const MAX_H = 180
/* Marge autour de la carte : la punaise et la photo en coin dépassent un peu de la carte. */
const PAD = 10

interface AnnonceThumbnailProps {
  annonce: Annonce
  /** Appelée au clic sur la miniature (ex. ouvrir l'aperçu en grand). */
  onOpen: OpenHandler
  /** Optionnel, 200 par défaut. Largeur maximale de la carte réduite, en px. */
  maxWidth?: number
  /** Optionnel, 180 par défaut. Hauteur maximale de la carte réduite, en px. */
  maxHeight?: number
}

/**
 * La carte de l'annonce telle qu'elle apparaît sur le tableau, en miniature.
 * Elle est dessinée à sa taille réelle sur le tableau desktop, puis réduite avec `transform: scale`.
 * Comme sur le tableau, la carte garde la taille de sa case : un texte trop long est coupé avec un fondu.
 */
export function AnnonceThumbnail({ annonce, onOpen, maxWidth = MAX_W, maxHeight = MAX_H }: AnnonceThumbnailProps) {
  const { cols, rows } = shapesFor(annonce, DESKTOP_SHAPES)[0]
  const width = cols * COL + (cols - 1) * GAP
  const height = rows * ROW + (rows - 1) * GAP
  // Jamais plus grand que la vraie carte du tableau (scale ≤ 1).
  const scale = Math.min(1, maxWidth / width, maxHeight / height)

  return (
    <div
      style={{
        position: 'relative',
        width: width * scale + 2 * PAD,
        height: height * scale + 2 * PAD,
        overflow: 'hidden',
        flexShrink: 0,
      }}
    >
      {/* display: grid : la carte remplit toute la case, comme sur le tableau. */}
      <div
        style={{ position: 'absolute', top: PAD, left: PAD, width, height, display: 'grid', transform: `scale(${scale})`, transformOrigin: 'top left' }}
      >
        <BoardItem
          slot={{ annonceId: annonce.id, col: 'auto', row: 'auto', tilt: 0, density: 'lg' }}
          annonce={annonce}
          accent={DEFAULT_ACCENT}
          tilt={false}
          onOpen={onOpen}
        />
      </div>
    </div>
  )
}
