import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { CREAM } from '../../theme/tokens'
import { CloseIcon } from '../ui/icons'

interface ImageLightboxProps {
  src: string
  alt: string
  onClose: () => void
}

/** Photo d'une annonce en plein écran, par-dessus la fiche. Un clic ou Échap la ferme et ramène à la fiche. */
export function ImageLightbox({ src, alt, onClose }: ImageLightboxProps) {
  const closeRef = useRef<HTMLButtonElement>(null)
  // Garde la dernière version de onClose sans relancer l'effet à chaque rendu.
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    closeRef.current?.focus()

    // Écouté en phase de capture, donc avant la fiche : Échap ferme la photo, pas la fiche.
    // Tab est bloqué : le seul élément utilisable est le bouton de fermeture.
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.key !== 'Tab') return
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') onCloseRef.current()
    }
    window.addEventListener('keydown', onKeyDown, true)

    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      previouslyFocused?.focus?.()
    }
  }, [])

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      onClick={() => onCloseRef.current()}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 200, // au-dessus de la fiche (zIndex 100)
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        background: 'rgba(0,0,0,.92)',
        cursor: 'zoom-out',
      }}
    >
      <img src={src} alt={alt} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', boxShadow: '0 30px 60px -20px rgba(0,0,0,.8)' }} />
      <button
        ref={closeRef}
        type="button"
        aria-label="Fermer la photo"
        onClick={() => onCloseRef.current()}
        style={{
          position: 'absolute',
          top: 12,
          right: 12,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 44,
          height: 44,
          borderRadius: '50%',
          border: '1px solid rgba(255,244,226,.4)',
          background: '#2A1D10',
          color: CREAM,
          cursor: 'pointer',
        }}
      >
        <CloseIcon />
      </button>
    </div>,
    document.body,
  )
}
