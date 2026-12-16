import { useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent, type MouseEvent } from 'react'
import type { Annonce, NiveauPriorite } from '../types/annonce'
import type { Slot } from '../layout/slot'
import { resolveCard, templateCodeOf } from './cards/registry'
import { photoAGauche } from './cards/types'
import { withDerivedDetails } from '../utils/derivedDetails'

/** Taille et place de la photo selon l'importance : plus l'annonce est importante, plus la photo est grande. */
const PHOTO_STYLE: Record<NiveauPriorite, CSSProperties> = {
  // Vignette qui dépasse du coin bas droit, pour ne pas cacher le titre.
  STANDARD: { bottom: -8, right: -8, width: 80, height: 80, padding: '4px 4px 10px', rotate: '4deg' },
  // Dépasse aussi du coin bas droit, pour ne pas cacher le titre ni la description.
  HAUTE_PRIORITE: { bottom: -10, right: -10, width: '30%', maxWidth: 180, aspectRatio: '4 / 3', padding: '6px 6px 16px', rotate: '3deg' },
  A_LA_UNE: { bottom: -10, right: -10, width: '34%', maxWidth: 280, aspectRatio: '4 / 3', padding: '8px 8px 22px', rotate: '2.5deg' },
}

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
  // Le template Polaroid affiche déjà la photo lui-même : pas de miniature en coin pour lui.
  const cornerImage = templateCodeOf(annonce) === 'POLAROID' ? undefined : annonce.details?.imageUrl
  const shown = withDerivedDetails(annonce)
  const afficheUne = templateCodeOf(annonce) === 'AFFICHE_UNE'
  const ref = useRef<HTMLDivElement>(null)

  // Repère les descriptions trop longues pour leur case (coupées par index.css, .card-resume)
  // et leur ajoute l'attribut data-clipped : un fondu montre alors que le texte continue.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const check = () => {
      el.querySelectorAll<HTMLElement>('.card-resume').forEach((p) => {
        const clipped = p.scrollHeight > p.clientHeight + 1 || p.scrollWidth > p.clientWidth + 1
        p.toggleAttribute('data-clipped', clipped)
      })
    }
    check()
    // À refaire quand la taille change (fenêtre, filtre…) et quand les polices ont fini de charger.
    const observer = new ResizeObserver(check)
    observer.observe(el)
    el.querySelectorAll('.card-resume').forEach((p) => observer.observe(p))
    document.fonts.ready.then(check)
    return () => observer.disconnect()
  }, [annonce])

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
      <Card annonce={shown} accent={accent} density={slot.density} variant={slot.variant} />
      {/* Photo de l'annonce épinglée en coin, comme un mini-polaroid. */}
      {cornerImage && (
        <img
          src={cornerImage}
          alt=""
          aria-hidden="true"
          style={{
            position: 'absolute',
            // Taille, place et inclinaison selon l'importance. L'inclinaison passe par `rotate`
            // (et non `transform`) : le soulèvement au survol (index.css) s'applique aussi à la photo.
            // Le modèle « À la une » a toujours une grande carte, donc toujours la grande photo.
            ...PHOTO_STYLE[afficheUne ? 'A_LA_UNE' : annonce.niveauPriorite],
            // Photo + bouton : la photo passe à gauche, le bouton et la date restent à droite (voir photoAGauche).
            ...(afficheUne && photoAGauche(shown) && { right: undefined, left: -10, rotate: '-2.5deg' }),
            objectFit: 'cover',
            background: '#FBFAF6',
            boxShadow: '0 8px 14px -6px rgba(40,20,5,.55)',
            pointerEvents: 'none', // le clic passe à travers et ouvre toujours la fiche
            zIndex: 2,
          }}
        />
      )}
    </div>
  )
}
