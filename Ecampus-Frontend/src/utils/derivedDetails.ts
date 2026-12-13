import { CATEGORY_LABELS } from '../config/categories'
import type { Annonce } from '../types/annonce'

const SHORT = new Intl.DateTimeFormat('fr-BE', { day: 'numeric', month: 'short' }) // « 12 déc. »
const LONG = new Intl.DateTimeFormat('fr-BE', { weekday: 'long', day: 'numeric', month: 'long' }) // « jeudi 12 décembre »
const MONTH = new Intl.DateTimeFormat('fr-BE', { month: 'short' }) // « déc. »

/** « 30.11 » : jour et mois sur deux chiffres, comme sur l'affiche. */
function dayDotMonth(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${two(date.getDate())}.${two(date.getMonth() + 1)}`
}

/**
 * Le back ne connaît pas les champs « décoratifs » des cartes (deadline, quand, kicker…) :
 * on les déduit des vraies données de l'annonce. Une valeur déjà présente (données de test) est gardée.
 */
export function withDerivedDetails(annonce: Annonce): Annonce {
  const event = annonce.eventDate ? new Date(annonce.eventDate) : null
  // Date limite d'un appel à projets : la date de l'événement, sinon la fin d'affichage.
  const limit = event ?? (annonce.expiresAt ? new Date(annonce.expiresAt) : null)
  const derived = {
    kicker: CATEGORY_LABELS[annonce.categorie],
    quand: SHORT.format(event ?? new Date(annonce.createdAt)),
    ...(event && { dateLabel: LONG.format(event), dateShort: MONTH.format(event) }),
    ...(limit && { deadline: dayDotMonth(limit), deadlineYear: String(limit.getFullYear()) }),
    // Le lien de l'annonce devient le bouton des cartes et de la fiche détaillée.
    ...(annonce.lien && { ctaHref: annonce.lien, ctaLabel: 'En savoir plus →', ctaLabelCourt: 'Voir →' }),
  }
  return { ...annonce, details: { ...derived, ...annonce.details } }
}
