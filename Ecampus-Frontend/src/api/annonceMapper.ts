import { CATEGORY_LABELS } from '../config/categories'
import type { Annonce, AnnonceDetails, CategorieAffichage } from '../types/annonce'

/**
 * Annonce telle que renvoyée par le backend (entité JPA sérialisée en JSON).
 * Tous les champs d'affichage sont facultatifs : le back ne garantit que le noyau.
 */
type ApiAnnonce = Omit<Annonce, 'details'> & { details?: AnnonceDetails | null }

const MOIS_LONGS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
const pad = (n: number) => String(n).padStart(2, '0')

/** Date ISO → Date valide, ou null. */
function toDate(iso?: string | null): Date | null {
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

/**
 * Les champs `details` viennent d'un auteur : on n'accepte que des liens http(s) ou relatifs,
 * jamais `javascript:` ou `data:` (sinon un lien piégé s'exécuterait au clic).
 */
function safeUrl(url?: string): string | undefined {
  if (!url) return undefined
  const u = url.trim()
  if (u.startsWith('/') || u.startsWith('#')) return u
  try {
    const parsed = new URL(u)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? u : undefined
  } catch {
    return undefined
  }
}

/** Texte → paragraphes (séparés par une ligne vide, sinon par un retour à la ligne). */
function toParagraphs(text: string): string[] {
  const blocks = text.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean)
  if (blocks.length > 1) return blocks
  return text.split('\n').map((s) => s.trim()).filter(Boolean)
}

/** Champs d'affichage déduits des colonnes du back, quand `details` n'en fournit pas. */
function deriveDetails(a: ApiAnnonce): AnnonceDetails {
  const label = CATEGORY_LABELS[a.categorie as CategorieAffichage] ?? ''
  const event = toDate(a.eventDate)
  const expires = toDate(a.expiresAt)
  const created = toDate(a.createdAt)

  const derived: AnnonceDetails = {
    kicker: label,
    kickerCourt: label,
    etiquette: label,
    rubrique: label,
    accroche: a.descriptionCourte ?? undefined,
    paragraphes: a.descriptionLongue ? toParagraphs(a.descriptionLongue) : undefined,
  }

  if (event) {
    derived.dateBig = pad(event.getDate())
    derived.dateLabel = `${MOIS_LONGS[event.getMonth()]} ${event.getFullYear()}`
    derived.dateShort = MOIS_COURTS[event.getMonth()]
    derived.quand = `${pad(event.getDate())} ${MOIS_COURTS[event.getMonth()]}`
    // Heure affichée seulement si elle n'est pas minuit (une date « sans heure » est stockée à 00:00).
    if (event.getHours() !== 0 || event.getMinutes() !== 0) {
      derived.horaire = `${pad(event.getHours())} h ${pad(event.getMinutes())}`
    }
  }
  if (expires) {
    derived.deadline = `${pad(expires.getDate())}.${pad(expires.getMonth() + 1)}`
    derived.deadlineYear = String(expires.getFullYear())
  }
  if (created) {
    derived.edition = `${MOIS_LONGS[created.getMonth()]} ${created.getFullYear()}`
    derived.editionCourte = `${MOIS_COURTS[created.getMonth()]} ${created.getFullYear()}`
  }
  return derived
}

/** Retire les clés undefined pour que `{...derived, ...serveur}` ne masque jamais une valeur. */
const defined = <T extends object>(o: T): Partial<T> =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '')) as Partial<T>

/**
 * Transforme une annonce du serveur en annonce affichable :
 * valeurs déduites des colonnes, puis surchargées par `details` s'il existe, puis liens assainis.
 */
export function fromApi(raw: ApiAnnonce): Annonce {
  const details: AnnonceDetails = { ...defined(deriveDetails(raw)), ...defined(raw.details ?? {}) }

  details.ctaHref = safeUrl(details.ctaHref)
  details.imageUrl = safeUrl(details.imageUrl)
  // Pas de lien valide : on retire aussi le libellé, pour ne pas afficher un bouton mort.
  if (!details.ctaHref) {
    delete details.ctaHref
    delete details.ctaLabel
    delete details.ctaLabelCourt
  }
  if (!details.imageUrl) delete details.imageUrl

  return { ...raw, details }
}
