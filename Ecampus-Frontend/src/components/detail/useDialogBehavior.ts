import { useEffect } from 'react'

interface RefLike<T> {
  current: T | null
}

/**
 * Comportement d'une fenêtre modale accessible :
 *  - Échap ferme ;
 *  - la touche Tab reste à l'intérieur de la fenêtre ;
 *  - le défilement de la page est bloqué (sans décaler la mise en page) ;
 *  - le focus va sur `initialFocusRef` à l'ouverture et revient sur l'élément précédent à la fermeture.
 */
export function useDialogBehavior(
  panelRef: RefLike<HTMLElement>,
  initialFocusRef: RefLike<HTMLElement>,
  onEscape: () => void,
) {
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    const body = document.body
    const prevOverflow = body.style.overflow
    const prevPadding = body.style.paddingRight

    const scrollbar = window.innerWidth - document.documentElement.clientWidth
    body.style.overflow = 'hidden'
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`
    initialFocusRef.current?.focus()

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onEscape()
        return
      }
      if (e.key !== 'Tab') return
      const panel = panelRef.current
      if (!panel) return
      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'),
      )
      if (focusables.length === 0) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      body.style.overflow = prevOverflow
      body.style.paddingRight = prevPadding
      previouslyFocused?.focus?.()
    }
    // Effet exécuté une seule fois à l'ouverture de la fenêtre.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}
