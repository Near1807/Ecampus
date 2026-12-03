import { useMemo, useState, type CSSProperties, type PointerEvent } from 'react'
import { BoardItem } from '../components/BoardItem'
import { EmptySlot } from '../components/EmptySlot'
import { MobileHeader } from '../components/layout/MobileHeader'
import { MobilePanel } from '../components/layout/MobilePanel'
import { ChevronLeftIcon, ChevronRightIcon } from '../components/ui/icons'
import { layoutMobile } from '../layout/board'
import { CREAM, FRAUNCES } from '../theme/tokens'
import type { Annonce } from '../types/annonce'

interface MobileBoardPageProps {
  annonces: Annonce[]
  accent: string
  tilt: boolean
  /** 0 = disposition par défaut ; un autre entier donne une autre disposition. */
  seed: number
}

const arrow = (side: 'left' | 'right'): CSSProperties => ({
  position: 'absolute',
  top: 8,
  [side]: 20,
  zIndex: 5,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 44,
  height: 44,
  borderRadius: '50%',
  background: 'rgba(22,17,13,.55)',
  border: '1px solid rgba(255,244,226,.25)',
  color: CREAM,
  cursor: 'pointer',
})

/** Page mobile : en-tête avec recherche et carrousel de panneaux (swipe + flèches). La navigation basse est dans AppLayout. */
export function MobileBoardPage({ annonces, accent, tilt, seed }: MobileBoardPageProps) {
  const panels = useMemo(() => layoutMobile(annonces, seed), [annonces, seed])
  const total = Math.max(panels.length, 1)
  const [index, setIndex] = useState(0)
  // Si une recherche réduit le nombre de panneaux, on reste dans les limites.
  const current = Math.min(index, total - 1)
  const [startX, setStartX] = useState<number | null>(null)
  const go = (i: number) => setIndex((i + total) % total)

  const onUp = (e: PointerEvent) => {
    if (startX === null) return
    const dx = e.clientX - startX
    setStartX(null)
    if (dx < -45) go(current + 1)
    else if (dx > 45) go(current - 1)
  }

  const byId = useMemo(() => new Map(annonces.map((a) => [a.id, a])), [annonces])

  return (
    <div style={{ width: '100%', maxWidth: 430, margin: '0 auto', height: '100%', minHeight: 520, position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column', background: '#16110D', color: CREAM, fontFamily: FRAUNCES }}>
      <MobileHeader accent={accent} />

      <main
        onPointerDown={(e) => setStartX(e.clientX)}
        onPointerUp={onUp}
        onPointerCancel={() => setStartX(null)}
        style={{ flex: '1 1 auto', minHeight: 0, position: 'relative', overflow: 'hidden', touchAction: 'pan-y' }}
      >
        <h1 className="sr">Panneaux d'annonces</h1>
        {panels.length === 0 && (
          <p style={{ textAlign: 'center', marginTop: 80, fontSize: 14, color: 'rgba(255,244,226,.7)' }}>
            Aucune annonce ne correspond à ta recherche.
          </p>
        )}
        <div style={{ display: 'flex', height: '100%', transform: `translateX(${-current * 100}%)`, transition: 'transform .5s cubic-bezier(.2,.8,.2,1)' }}>
          {panels.map((panel, i) => (
            <MobilePanel key={panel.title} index={i} current={current} total={total} title={panel.title}>
              {panel.slots.map((slot, k) => {
                if (slot.annonceId === null) return <EmptySlot key={`empty-${k}`} col={slot.col} row={slot.row} />
                const annonce = byId.get(slot.annonceId)
                if (!annonce) return null
                return <BoardItem key={`${annonce.id}-${k}`} slot={slot} annonce={annonce} accent={accent} tilt={tilt} />
              })}
            </MobilePanel>
          ))}
        </div>

        <button type="button" onClick={() => go(current - 1)} aria-label="Panneau précédent" style={arrow('left')}>
          <ChevronLeftIcon />
        </button>
        <button type="button" onClick={() => go(current + 1)} aria-label="Panneau suivant" style={arrow('right')}>
          <ChevronRightIcon />
        </button>
      </main>
    </div>
  )
}
