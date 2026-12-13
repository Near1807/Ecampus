import type { Annonce } from '../types/annonce'

/** Minuscules et sans accents : « Soirée » devient « soiree ». */
function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/**
 * Vrai si le texte recherché apparaît dans le titre ou une des descriptions.
 * Une recherche vide garde toutes les annonces.
 */
export function matchesSearch(annonce: Annonce, query: string): boolean {
  const q = normalize(query.trim())
  if (q === '') return true
  return [annonce.titre, annonce.descriptionCourte ?? '', annonce.descriptionLongue]
    .some((field) => normalize(field).includes(q))
}

/** Vrai si la recherche apparaît dans un des textes (majuscules et accents ignorés). Recherche vide = vrai. */
export function matchesText(query: string, ...fields: (string | null | undefined)[]): boolean {
  const q = normalize(query.trim())
  if (q === '') return true
  return fields.some((field) => normalize(field ?? '').includes(q))
}
