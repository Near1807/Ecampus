import type { Annonce } from '../../types/annonce'
import type { Density } from '../../theme/tokens'
import { tiltFor } from '../../layout/slot'

/** Props communes à toutes les cartes (un gabarit = un composant). */
export interface CardProps {
  annonce: Annonce
  accent: string
  density: Density
  /** Variante propre à certains gabarits (ex. 'minimal' pour AfficheUne). */
  variant?: string
}

/** Texte affiché sur la carte du tableau : la description courte, sinon la longue. La fiche détaillée montre les deux. */
export function resumeOf(annonce: Annonce): string {
  return annonce.descriptionCourte?.trim() || annonce.descriptionLongue
}

/** Inclinaison légère et stable du bouton/lien d'une carte (entre -2° et +2° environ), comme un papier épinglé à la main. */
export function ctaTilt(annonce: Annonce): string {
  return `${(tiltFor(`${annonce.id}-cta`) * 0.8).toFixed(1)}deg`
}

/** Étiquette de catégorie : version complète en desktop, courte en mobile. */
export function kickerOf(annonce: Annonce, density: Density): string {
  const d = annonce.details
  return density === 'lg' ? (d?.kicker ?? '') : (d?.kickerCourt ?? d?.kicker ?? '')
}

/**
 * Carte « À la une » avec une photo et un bouton (lien) : la photo se place en bas à gauche,
 * le bouton et la date (sous le bouton) en bas à droite, pour que rien ne se cache.
 * `annonce` doit déjà passer par withDerivedDetails (c'est là que le bouton est créé).
 */
export function photoAGauche(annonce: Annonce): boolean {
  const d = annonce.details ?? {}
  return !!d.imageUrl && !!d.ctaLabel
}
