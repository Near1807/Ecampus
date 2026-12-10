import type { CategorieAffichage, NiveauPriorite } from '../types/annonce'

export type FilterId = 'all' | CategorieAffichage

export interface FilterDef {
  id: FilterId
  label: string
  /** 'ACCENT' = couleur d'accent du thème */
  swatch: string
}

/** Filtres de la barre du tableau (desktop). */
export const FILTERS: FilterDef[] = [
  { id: 'all', label: 'Tout', swatch: 'transparent' },
  { id: 'EVENEMENT', label: 'Événements', swatch: 'ACCENT' },
  { id: 'OBJET_TROUVE', label: 'Objets trouvés', swatch: '#E7C873' },
  { id: 'JOURNAL', label: 'Journal', swatch: '#F3EEE3' },
  { id: 'APPEL_A_PROJET', label: 'Appels à projet', swatch: '#3D6BB3' },
]

/** Nom lisible de chaque catégorie (fiche détaillée). */
export const CATEGORY_LABELS: Record<CategorieAffichage, string> = {
  EVENEMENT: 'Événement',
  OBJET_TROUVE: 'Objet trouvé',
  OBJET_A_DONNER: 'Objet à donner',
  APPEL_A_PROJET: 'Appel à projets',
  PUBLICITE: 'Publicité',
  ANNONCE_ADMINISTRATION: "Annonce de l'administration",
  JOURNAL: 'Journal',
}

/** Nom complet de chaque niveau d'importance (administration, Mes annonces), du moins au plus visible. */
export const PRIORITY_NAMES: Record<NiveauPriorite, string> = {
  STANDARD: 'Standard',
  HAUTE_PRIORITE: 'Important',
  A_LA_UNE: 'À la une',
}

/** Étiquette affichée selon le niveau de priorité (vide pour STANDARD). */
export const PRIORITY_LABELS: Record<NiveauPriorite, string> = {
  A_LA_UNE: 'À la une',
  HAUTE_PRIORITE: 'Important',
  STANDARD: '',
}
