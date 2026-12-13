import { useState, type CSSProperties } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { fetchContactAuteur } from '../../api/annonces'
import { useAuth } from '../../auth/AuthContext'
import type { Annonce } from '../../types/annonce'

/** Texte du bouton et du mail, selon la catégorie. */
const WORDING = {
  OBJET_TROUVE: {
    label: "C'est à moi !",
    subject: 'Objet trouvé',
    message: (titre: string) =>
      `Je pense que l'objet de ton annonce « ${titre} » sur Ecampus est à moi.\n` +
      `Voici comment le reconnaître : \n`,
  },
  OBJET_A_DONNER: {
    label: "Ça m'intéresse !",
    subject: 'Objet à donner',
    message: (titre: string) =>
      `Ton annonce « ${titre} » sur Ecampus m'intéresse.\n` +
      `Est-ce qu'elle est toujours disponible ? Quand pourrais-je passer la récupérer ?\n`,
  },
} as const

/** Vrai si l'auteur de cette annonce peut être contacté par mail depuis la fiche. */
export function canContactAuthor(annonce: Annonce): annonce is Annonce & { categorie: keyof typeof WORDING } {
  return annonce.categorie in WORDING
}

/**
 * « C'est à moi ! » / « Ça m'intéresse ! » : ouvre la messagerie de l'ordinateur
 * avec un mail prêt à envoyer à l'auteur de l'annonce.
 */
export function ContactAuthorButton({ annonce, style }: { annonce: Annonce; style: CSSProperties }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [error, setError] = useState('')

  // Pas de bouton pour une catégorie non prévue, une annonce pas encore validée
  // (aperçus de l'admin et du formulaire : le back refuserait), ni sur sa propre annonce.
  if (!canContactAuthor(annonce) || annonce.validationStatus !== 'VALIDE' || (user && user.id === annonce.auteurId)) {
    return null
  }
  const wording = WORDING[annonce.categorie]

  async function contact() {
    if (!user) {
      // Connexion d'abord, puis retour sur la page actuelle.
      navigate('/login', { state: { from: location } })
      return
    }
    setError('')
    try {
      const { prenom, mail } = await fetchContactAuteur(annonce.id)
      const subject = `${wording.subject} : ${annonce.titre}`
      const body = `Bonjour ${prenom},\n\n${wording.message(annonce.titre)}\nMerci !\n${user.firstname} ${user.lastname}`
      // encodeURIComponent : espaces, accents et retours à la ligne passent correctement dans le lien.
      window.location.href = `mailto:${mail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    } catch {
      setError("Impossible de récupérer le contact de l'auteur. Réessaie plus tard.")
    }
  }

  return (
    <>
      <button type="button" onClick={contact} style={style}>
        {wording.label}
      </button>
      {error && (
        <span role="alert" style={{ fontSize: 13, color: '#B3261E' }}>
          {error}
        </span>
      )}
    </>
  )
}
