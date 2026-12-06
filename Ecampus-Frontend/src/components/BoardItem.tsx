import { useRef, type KeyboardEvent, type MouseEvent } from 'react'
import type { Annonce } from '../types/annonce'
import type { Slot } from '../layout/slot'
import { resolveCard } from './cards/registry'

/** Appelée au clic sur une annonce, avec la position de sa carte (pour animer l'agrandissement). */
export type OpenHandler = (annonce: Annonce, rect: DOMRect) => void

interface BoardItemProps {
  slot: Slot
  annonce: Annonce
  accent: string
  /** Inclinaison activée ? */
  tilt: boolean
  /** Estompe l'annonce (filtre actif sur une autre catégorie). */
  dimmed?: boolean
  /** Si fourni, l'annonce est cliquable et ouvre sa fiche détaillée. */
  onOpen?: OpenHandler
}

/** Place une annonce sur la grille : position, inclinaison, atténuation, clic ; puis délègue à la carte du template. */
export function BoardItem({ slot, annonce, accent, tilt, dimmed = false, onOpen }: BoardItemProps) {
  const Card = resolveCard(annonce)
  const ref = useRef<HTMLDivElement>(null)

  const open = () => {
    if (onOpen && ref.current) onOpen(annonce, ref.current.getBoundingClientRect())
  }
  // Un clic sur un lien de la carte (ex. « S'inscrire ») suit le lien au lieu d'ouvrir la fiche.
  const onClick = (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest('a')) return
    open()
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      open()
    }
  }

  return (
    <div
      ref={ref}
      className={slot.wide ? 'board-item wide' : 'board-item'}
      role={onOpen ? 'button' : undefined}
      tabIndex={onOpen ? 0 : undefined}
      aria-haspopup={onOpen ? 'dialog' : undefined}
      aria-label={onOpen ? `Ouvrir l'annonce : ${annonce.titre}` : undefined}
      onClick={onOpen ? onClick : undefined}
      onKeyDown={onOpen ? onKeyDown : undefined}
      style={{
        gridColumn: slot.col,
        gridRow: slot.row,
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        opacity: dimmed ? 0.2 : 1,
        filter: `grayscale(${dimmed ? 1 : 0})`,
        transform: `rotate(${tilt ? slot.tilt : 0}deg)`,
        transition: 'opacity .35s ease, filter .35s ease, transform .35s ease',
      }}
    >
      <Card annonce={annonce} accent={accent} density={slot.density} variant={slot.variant} />
    </div>
  )
}
