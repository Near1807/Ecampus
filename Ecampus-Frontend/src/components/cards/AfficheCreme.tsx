import type { CSSProperties } from 'react'
import { ANTON, CREAM, FRAUNCES, MONO, pick, type Density } from '../../theme/tokens'
import { Pin } from '../ui/Pin'
import { Tag } from '../ui/Tag'
import { kickerOf, resumeOf, type CardProps } from './types'

/** Titre sobre (importance Standard) : police du texte, couleur d'encre, taille raisonnable. */
const CALM_TITLE = (density: Density): CSSProperties => ({
  margin: 0,
  fontFamily: FRAUNCES,
  fontWeight: 600,
  fontSize: pick(density, 24, 22, 18),
  lineHeight: 1.15,
  color: '#2A211A',
})

/** Template AFFICHE_CREME (et STANDARD) — affiche crème, gros titre en couleur d'accent. */
export function AfficheCreme({ annonce, accent, density }: CardProps) {
  const d = annonce.details ?? {}
  const lg = density === 'lg'
  // Importance Standard : la grande police rouge prend trop de place, on garde un titre sobre.
  const calm = annonce.niveauPriorite === 'STANDARD'
  return (
    <article
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        flex: '1 1 auto',
        background: CREAM,
        color: '#2A211A',
        borderRadius: 2,
        boxShadow: `0 2px 0 rgba(0,0,0,.08), 0 ${lg ? 16 : 12}px ${lg ? 24 : 20}px -10px rgba(40,20,5,.5)`,
      }}
    >
      <Pin color="green" />
      <div
        style={{
          flex: '1 1 auto',
          minHeight: 0,
          overflow: 'hidden',
          padding: pick(density, '24px 26px 20px', '16px 20px', '14px 14px 12px'),
          display: 'flex',
          flexDirection: 'column',
          gap: pick(density, 10, 8, 8),
        }}
      >
        <Tag
          fontSize={pick(density, 11, 10, 10)}
          padding={lg ? '4px 8px' : '2px 6px'}
          border={`1px solid ${accent}`}
          color={accent}
          alignSelf="flex-start"
        >
          {kickerOf(annonce, density) || 'Annonce'}
        </Tag>
        {/* Grand titre : 26 px en demi-largeur, « AFTERWORK » tient dans une carte d'une colonne */}
        <h2 style={calm ? CALM_TITLE(density) : { margin: 0, fontFamily: ANTON, fontWeight: 400, fontSize: pick(density, 52, 38, 26), lineHeight: 0.92, textTransform: 'uppercase', color: accent }}>
          {annonce.titre}
        </h2>
        <p className="card-resume" style={{ margin: lg ? 0 : 'auto 0 0', fontFamily: FRAUNCES, fontSize: pick(density, 16, 14, 12.5), lineHeight: 1.35 }}>
          {resumeOf(annonce)}
        </p>
        {lg && d.signature && (
          <p style={{ margin: 'auto 0 0', fontFamily: MONO, fontSize: 11, color: '#6B5A4A' }}>{d.signature}</p>
        )}
      </div>
    </article>
  )
}
