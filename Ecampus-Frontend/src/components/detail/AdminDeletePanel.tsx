import { useId, useState } from 'react'
import { CREAM, MONO } from '../../theme/tokens'

/* Mêmes couleurs que la fiche (AnnonceModal) : texte sombre sur papier clair. */
const INK = '#2A211A'
const MUTED = '#6B5A4A'
const RULE = 'rgba(42,33,26,.16)'
const DANGER = '#B3261E'

interface AdminDeletePanelProps {
  /** Envoie le motif à l'auteur et supprime l'annonce. Doit lever une erreur en cas d'échec. */
  onConfirm: (motif: string) => Promise<void>
}

const buttonBase = {
  height: 40,
  padding: '0 18px',
  borderRadius: 999,
  fontFamily: MONO,
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
} as const

/**
 * Outil de modération en bas de la fiche d'une annonce : supprimer l'annonce avec un motif
 * obligatoire, envoyé à l'auteur dans la messagerie.
 */
export function AdminDeletePanel({ onConfirm }: AdminDeletePanelProps) {
  const [open, setOpen] = useState(false)
  const [motif, setMotif] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const fieldId = useId()

  async function confirm() {
    if (motif.trim() === '') {
      setError("Explique à l'auteur pourquoi son annonce est supprimée.")
      return
    }
    setSending(true)
    setError('')
    try {
      await onConfirm(motif.trim())
      // En cas de succès, le parent ferme la fiche : rien d'autre à faire ici.
    } catch {
      setError("L'annonce n'a pas pu être supprimée. Réessaie plus tard.")
      setSending(false)
    }
  }

  if (!open) {
    return (
      <div style={{ borderTop: `1px solid ${RULE}`, paddingTop: 18 }}>
        <button
          type="button"
          onClick={() => setOpen(true)}
          style={{ ...buttonBase, background: 'transparent', color: DANGER, border: `1px solid ${DANGER}` }}
        >
          Supprimer l'annonce (modération)
        </button>
      </div>
    )
  }

  return (
    <section style={{ borderTop: `1px solid ${RULE}`, paddingTop: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <label htmlFor={fieldId} style={{ fontFamily: MONO, fontSize: 12, fontWeight: 600, letterSpacing: '.04em', color: INK }}>
        Motif envoyé à l'auteur (obligatoire)
      </label>
      <textarea
        id={fieldId}
        value={motif}
        onChange={(e) => setMotif(e.target.value)}
        disabled={sending}
        rows={3}
        placeholder="Ex. : cette annonce ne respecte pas le règlement du tableau…"
        style={{ width: '100%', boxSizing: 'border-box', padding: 12, borderRadius: 8, border: `1px solid ${RULE}`, background: '#fff', color: INK, fontFamily: MONO, fontSize: 13, resize: 'vertical' }}
      />
      {error !== '' && (
        <p role="alert" style={{ margin: 0, fontFamily: MONO, fontSize: 12.5, color: DANGER }}>
          {error}
        </p>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        <button
          type="button"
          onClick={confirm}
          disabled={sending}
          style={{ ...buttonBase, background: DANGER, color: CREAM, border: 0, opacity: sending ? 0.6 : 1 }}
        >
          {sending ? 'Suppression…' : 'Confirmer la suppression'}
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(false)
            setMotif('')
            setError('')
          }}
          disabled={sending}
          style={{ ...buttonBase, background: 'transparent', color: MUTED, border: 0 }}
        >
          Annuler
        </button>
      </div>
    </section>
  )
}
