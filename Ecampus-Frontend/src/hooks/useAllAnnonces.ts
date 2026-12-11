import { useEffect, useState } from 'react'
import { fetchAllAnnonces } from '../api/annonces'
import { withFirstImage } from '../api/images'
import { fetchUserName } from '../api/users'
import type { Annonce } from '../types/annonce'

/** Charge toutes les annonces (vue admin) et le nom de leurs auteurs. */
export function useAllAnnonces() {
  const [annonces, setAnnonces] = useState<Annonce[]>([])
  /** { idAuteur: "Prénom Nom" } */
  const [auteurs, setAuteurs] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const ctrl = new AbortController()
    fetchAllAnnonces(ctrl.signal)
      .then(async (data) => {
        // Chaque auteur une seule fois (new Set retire les doublons), puis tous les noms en parallèle.
        const ids = [...new Set(data.map((a) => a.auteurId).filter((id): id is string => id !== undefined))]
        const noms = await Promise.all(
          ids.map((id) => fetchUserName(id, ctrl.signal).catch(() => 'Auteur inconnu')),
        )
        if (ctrl.signal.aborted) return
        setAnnonces(data)
        setAuteurs(Object.fromEntries(ids.map((id, i) => [id, noms[i]])))
        // Puis les images, sans bloquer l'affichage de la liste.
        void withFirstImage(data, ctrl.signal).then((withImgs) => {
          if (ctrl.signal.aborted) return
          setAnnonces((current) => current.map((a) => withImgs.find((w) => w.id === a.id) ?? a))
        })
      })
      .catch((e: unknown) => {
        if (!ctrl.signal.aborted) setError(e instanceof Error ? e.message : 'Erreur inconnue')
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false)
      })
    return () => ctrl.abort()
  }, [])

  return { annonces, setAnnonces, auteurs, loading, error }
}
