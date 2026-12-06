import type { CSSProperties } from 'react'
import { ANTON, CREAM, FRAUNCES, gridBlue, ruledPaper } from '../../theme/tokens'

/** Apparence de l'en-tête de la fiche détaillée : reprend l'identité de la carte cliquée. */
export interface HeroTone {
  /** fond de l'en-tête */
  surface: CSSProperties
  /** couleur du texte principal */
  fg: string
  /** couleur du texte secondaire */
  muted: string
  titleFont: string
  /** titre en capitales */
  upper: boolean
  /** couleur du titre si différente du texte (ex. affiche crème : couleur d'accent) */
  titleColor?: string
}

export function heroTone(templateCode: string, accent: string): HeroTone {
  switch (templateCode) {
    case 'AFFICHE_UNE':
    case 'AFFICHE_ACCENT':
      return { surface: { background: accent }, fg: CREAM, muted: 'rgba(255,244,226,.8)', titleFont: ANTON, upper: true }
    case 'AFFICHE_SOMBRE':
      return { surface: { background: '#231D18' }, fg: CREAM, muted: 'rgba(255,244,226,.75)', titleFont: ANTON, upper: true }
    case 'APPEL_PROJET':
      return { surface: gridBlue(22), fg: '#EAF1FF', muted: 'rgba(234,241,255,.8)', titleFont: FRAUNCES, upper: false }
    case 'JOURNAL_UNE':
    case 'BREVE':
    case 'NOTE_JOURNAL':
      return { surface: { background: '#F3EEE3' }, fg: '#1D1A16', muted: '#5E5648', titleFont: FRAUNCES, upper: false }
    case 'ETIQUETTE':
      return { surface: { background: '#E7C873' }, fg: '#2B2108', muted: 'rgba(43,33,8,.72)', titleFont: FRAUNCES, upper: false }
    case 'POST_IT':
      return { surface: { background: '#F6DC5B' }, fg: '#2B2410', muted: 'rgba(43,36,16,.72)', titleFont: FRAUNCES, upper: false }
    case 'POLAROID':
      return { surface: { background: '#FBFAF6' }, fg: '#2A241B', muted: '#5E5648', titleFont: FRAUNCES, upper: false }
    case 'FEUILLE_QUADRILLEE':
      return { surface: ruledPaper(14), fg: '#1A2233', muted: '#44506B', titleFont: FRAUNCES, upper: false }
    default: // STANDARD, AFFICHE_CREME
      return { surface: { background: CREAM }, fg: '#2A211A', muted: '#6B5A4A', titleFont: ANTON, upper: true, titleColor: accent }
  }
}
