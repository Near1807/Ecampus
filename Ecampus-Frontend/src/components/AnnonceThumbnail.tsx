import { useLayoutEffect, useRef, useState } from 'react'
import { DESKTOP_SHAPES, shapesFor } from '../layout/shapes'
import { DEFAULT_ACCENT } from '../theme/tokens'
import type { Annonce } from '../types/annonce'
import { BoardItem, type OpenHandler } from './BoardItem'

/* Taille d'une case du tableau desktop (voir BoardPage : 6 colonnes, lignes de 104 px min, 22 px d'écart). */
const COL = 196
const ROW = 104
const GAP = 22

/* Place maximale prise par défaut par la carte réduite (hauteur calculée sur la taille minimale de la case). */
const MAX_W = 200
const MAX_H = 180
/* Hauteur affichée maximale, par rapport à maxHeight : au-delà (annonce très longue), le bas de la carte est coupé. */
const SHOWN_RATIO = 260 / 180
/* Marge autour de la carte : la punaise et la photo en coin dépassent un peu de la carte. */
const PAD = 10

interface AnnonceThumbnailProps {
  annonce: Annonce
  /** Appelée au clic sur la miniature (ex. ouvrir l'aperçu en grand). */
  onOpen: OpenHandler
  /** Optionnel, 200 par défaut. Largeur maximale de la carte réduite, en px. */
  maxWidth?: number
  /** Optionnel, 180 par défaut. Hauteur maximale de la carte réduite (sur la taille minimale de la case), en px. */
  maxHeight?: number
}

/**
 * La carte de l'annonce telle qu'elle apparaît sur le tableau, en miniature.
 * Elle est dessinée à sa taille réelle sur le tableau desktop, puis réduite avec `transform: scale`.
 * Sa hauteur réelle (le texte peut l'allonger, comme sur le tableau) est mesurée pour réserver la bonne place.
 */
export function AnnonceThumbnail({ annonce, onOpen, maxWidth = MAX_W, maxHeight = MAX_H }: AnnonceThumbnailProps) {
  const { cols, rows } = shapesFor(annonce, DESKTOP_SHAPES)[0]
  const width = cols * COL + (cols - 1) * GAP
  const height = rows * ROW + (rows - 1) * GAP
  // Jamais plus grand que la vraie carte du tableau (scale ≤ 1).
  const scale = Math.min(1, maxWidth / width, maxHeight / height)

  // Hauteur réelle de la carte, mesurée après affichage puis à chaque changement de taille.
  // offsetHeight ignore le `scale` : c'est bien la hauteur avant réduction.
  const innerRef = useRef<HTMLDivElement>(null)
  const [realHeight, setRealHeight] = useState(height)
  useLayoutEffect(() => {
    const el = innerRef.current
    if (!el) return
    const observer = new ResizeObserver(() => setRealHeight(el.offsetHeight))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <div
      style={{
        position: 'relative',
        width: width * scale + 2 * PAD,
        height: Math.min(realHeight * scale + 2 * PAD, maxHeight * SHOWN_RATIO),
        overflow: 'hidden',
        flexShrink: 0,
      }}
    >
      {/* display: grid : la carte remplit toute la case, comme sur le tableau. */}
      <div
        ref={innerRef}
        style={{ position: 'absolute', top: PAD, left: PAD, width, minHeight: height, display: 'grid', transform: `scale(${scale})`, transformOrigin: 'top left' }}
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
