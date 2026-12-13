import { useEffect, useState } from 'react'
import { fetchAnnonces } from '../api/annonces'
import { withFirstImage } from '../api/images'
import type { Annonce } from '../types/annonce'

export function useAnnonces() {
  const [annonces, setAnnonces] = useState<Annonce[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const ctrl = new AbortController()
    fetchAnnonces(ctrl.signal)
      .then((data) => {
        if (ctrl.signal.aborted) return
        setAnnonces(data) // le tableau s'affiche tout de suite, sans attendre les images
        void withFirstImage(data, ctrl.signal).then((withImgs) => {
          if (ctrl.signal.aborted) return
          // On ne remplace que les annonces encore présentes (un admin a pu en supprimer une entre-temps).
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

  return { annonces, setAnnonces, loading, error }
}
