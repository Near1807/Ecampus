import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CATEGORY_LABELS, PRIORITY_LABELS } from '../../config/categories'
import { ANTON, CREAM, FRAUNCES, MONO } from '../../theme/tokens'
import type { Annonce } from '../../types/annonce'
import { formatDate } from '../../utils/date'
import { downloadIcs } from '../../utils/ics'
import { templateCodeOf } from '../cards/registry'
import { Pin } from '../ui/Pin'
import { Tag } from '../ui/Tag'
import { ContactAuthorButton } from './ContactAuthorButton'
import { heroTone } from './heroTone'
import { ImageLightbox } from './ImageLightbox'
import { useDialogBehavior } from './useDialogBehavior'

interface AnnonceModalProps {
  annonce: Annonce
  accent: string
  /** Position de la carte cliquée : la fiche s'agrandit depuis cet endroit. */
  originRect: DOMRect | null
  onClose: () => void
  /** Optionnel : contenu ajouté en bas de la fiche (ex. outils de modération pour un admin). */
  actions?: ReactNode
}

/* Couleurs de la partie « papier » de la fiche */
const PAPER = '#FFF9EF'
const INK = '#2A211A'
const MUTED = '#6B5A4A'
const RULE = 'rgba(42,33,26,.16)'

const TRANSITION = 'transform .42s cubic-bezier(.2,.8,.2,1), opacity .25s ease'
const PAD_X = 'clamp(20px, 5vw, 44px)'

/** Chiffres clés affichés dans l'en-tête (date, heure, lieu, date limite). */
function heroFacts(a: Annonce): { label: string; value: string }[] {
  const d = a.details ?? {}
  const facts: { label: string; value: string }[] = []
  if (d.dateBig) {
    facts.push({ label: 'Date', value: [d.dateBig, d.dateLabel ?? d.dateShort].filter(Boolean).join(' ') })
    if (d.horaire) facts.push({ label: 'Heure', value: d.horaire })
  } else if (d.dateLabel) {
    facts.push({ label: 'Quand', value: [d.dateLabel, d.horaire].filter(Boolean).join(' · ') })
  } else if (d.horaire) {
    facts.push({ label: 'Horaire', value: d.horaire })
  }
  if (d.lieu) facts.push({ label: 'Lieu', value: d.lieu })
  if (d.deadline) facts.push({ label: 'Date limite', value: [d.deadline, d.deadlineYear].filter(Boolean).join('.') })
  return facts
}

const sectionTitle = (accent: string) =>
  ({
    margin: '0 0 12px',
    fontFamily: MONO,
    fontSize: 11.5,
    fontWeight: 600,
    letterSpacing: '.12em',
    textTransform: 'uppercase' as const,
    color: accent,
  })

const button = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: 44,
  padding: '0 20px',
  borderRadius: 999,
  fontFamily: MONO,
  fontSize: 13,
  fontWeight: 600,
  textDecoration: 'none',
  cursor: 'pointer',
} as const

/** Fiche détaillée d'une annonce : s'agrandit depuis la carte cliquée avec toutes les informations. */
export function AnnonceModal({ annonce, accent, originRect, onClose, actions }: AnnonceModalProps) {
  const d = annonce.details ?? {}
  const tone = heroTone(templateCodeOf(annonce), accent)

  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const closing = useRef(false)
  const started = useRef(false)
  const reduceMotion = useRef(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [shown, setShown] = useState(false)
  /** Photo affichée en plein écran ? */
  const [zoomed, setZoomed] = useState(false)
  const titleId = useId()

  /** Décalage et échelle pour que la fiche « se pose » exactement sur la carte d'origine. */
  const fromOrigin = (el: HTMLElement) => {
    if (!originRect) return null
    const r = el.getBoundingClientRect()
    const scale = Math.min(1, Math.max(0.15, originRect.width / r.width))
    const dx = originRect.left + originRect.width / 2 - (r.left + r.width / 2)
    const dy = originRect.top + originRect.height / 2 - (r.top + r.height / 2)
    return `translate(${dx}px, ${dy}px) scale(${scale})`
  }

  // Ouverture : la fiche part de la carte cliquée et grandit jusqu'au centre.
  useLayoutEffect(() => {
    // En développement, React exécute les effets deux fois (StrictMode) : on ne démarre l'animation qu'une fois.
    if (started.current) return
    started.current = true
    const el = panelRef.current
    const start = el && !reduceMotion.current ? fromOrigin(el) : null
    if (el && start) {
      el.style.transition = 'none'
      el.style.transform = start
      el.style.opacity = '0.4'
      void el.offsetWidth // force le calcul avant de lancer la transition
      requestAnimationFrame(() => {
        el.style.transition = TRANSITION
        el.style.transform = 'none'
        el.style.opacity = '1'
        setShown(true)
      })
    } else {
      setShown(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Fermeture : la fiche retourne vers la carte, puis disparaît.
  const requestClose = () => {
    if (closing.current) return
    closing.current = true
    setShown(false)
    const el = panelRef.current
    const end = el && !reduceMotion.current ? fromOrigin(el) : null
    if (el && end) {
      el.style.transition = TRANSITION
      el.style.transform = end
      el.style.opacity = '0'
      window.setTimeout(onClose, 320)
    } else {
      window.setTimeout(onClose, 180)
    }
  }

  useDialogBehavior(panelRef, closeRef, requestClose)

  const facts = heroFacts(annonce)
  const kicker = d.kicker ?? CATEGORY_LABELS[annonce.categorie]
  const priority = PRIORITY_LABELS[annonce.niveauPriorite]
  const paragraphs =
    d.paragraphes && d.paragraphes.length > 0
      ? d.paragraphes
      : annonce.descriptionLongue.split(/\n{2,}/).filter((p) => p.trim() !== '')
  const resume = annonce.descriptionCourte?.trim()
  const published = formatDate(annonce.createdAt)
  const expires = formatDate(annonce.expiresAt)
  const meta = [
    published && `Publiée le ${published}`,
    expires && `Affichée jusqu'au ${expires}`,
    d.ref,
  ].filter(Boolean)
  const titleColor = tone.titleColor ?? tone.fg
  const contact = d.contact

  return createPortal(
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) requestClose()
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'clamp(8px, 3vw, 24px)',
        background: 'rgba(12,7,3,.74)',
        backdropFilter: 'blur(3px)',
        opacity: shown ? 1 : 0,
        transition: 'opacity .25s ease',
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        style={{
          position: 'relative',
          width: 'min(940px, 100%)',
          maxHeight: '100%',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          borderRadius: 6,
          background: PAPER,
          color: INK,
          fontFamily: FRAUNCES,
          boxShadow: '0 40px 90px -20px rgba(0,0,0,.7)',
        }}
      >
        <button
          ref={closeRef}
          type="button"
          onClick={requestClose}
          aria-label="Fermer la fiche"
          style={{ position: 'absolute', top: 12, right: 12, zIndex: 6, width: 44, height: 44, borderRadius: '50%', border: '1px solid rgba(255,244,226,.4)', background: '#2A1D10', color: CREAM, cursor: 'pointer', fontSize: 20, lineHeight: 1 }}
        >
          <span aria-hidden="true">✕</span>
        </button>

        <div style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto' }}>
          {/* ---------- En-tête : reprend l'identité de la carte ---------- */}
          <div
            style={{
              position: 'relative',
              ...tone.surface,
              color: tone.fg,
              padding: `clamp(30px, 5vw, 48px) ${PAD_X} clamp(22px, 4vw, 34px)`,
              borderBottom: `1px solid ${RULE}`,
            }}
          >
            <Pin color="white" top={10} />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '24px 36px', alignItems: 'flex-start' }}>
              <div style={{ flex: '1 1 320px', minWidth: 0, paddingRight: 40 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                  <Tag fontSize={11.5} padding="4px 9px" border={`1px solid ${tone.fg}`} color={tone.fg}>
                    {kicker}
                  </Tag>
                  {priority && (
                    <span style={{ fontFamily: ANTON, fontSize: 15, letterSpacing: '.06em', textTransform: 'uppercase', border: `2px solid ${tone.fg}`, borderRadius: 3, padding: '4px 9px 2px', transform: 'rotate(-4deg)' }}>
                      {priority}
                    </span>
                  )}
                </div>

                <h2
                  id={titleId}
                  style={{
                    margin: 0,
                    fontFamily: tone.titleFont,
                    fontWeight: tone.titleFont === ANTON ? 400 : 600,
                    fontSize: tone.titleFont === ANTON ? 'clamp(40px, 8vw, 78px)' : 'clamp(28px, 5vw, 46px)',
                    lineHeight: tone.titleFont === ANTON ? 0.94 : 1.1,
                    textTransform: tone.upper ? 'uppercase' : 'none',
                    color: titleColor,
                  }}
                >
                  {annonce.titre}
                  {d.sousTitre && (
                    <span style={{ display: 'block', color: 'transparent', WebkitTextStroke: `2px ${tone.fg}` }}>{d.sousTitre}</span>
                  )}
                </h2>

                {d.intervenant && (
                  <p style={{ margin: '14px 0 0', fontSize: 18, fontStyle: 'italic' }}>{d.intervenant}</p>
                )}

                {facts.length > 0 && (
                  <dl style={{ margin: '24px 0 0', display: 'flex', flexWrap: 'wrap', gap: '14px 32px' }}>
                    {facts.map((f) => (
                      <div key={f.label}>
                        <dt style={{ fontFamily: MONO, fontSize: 10.5, letterSpacing: '.1em', textTransform: 'uppercase', color: tone.muted }}>{f.label}</dt>
                        <dd style={{ margin: '3px 0 0', fontSize: 19, fontWeight: 600 }}>{f.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}

                {/* Description courte (celle de la carte) en accroche ; la longue est dans « À propos ». */}
                {resume && (
                  <p style={{ margin: '22px 0 0', maxWidth: 560, fontSize: 19, fontStyle: 'italic', lineHeight: 1.4 }}>{resume}</p>
                )}
              </div>

              {d.imageUrl && (
                <figure style={{ flex: '0 0 auto', width: 'min(260px, 100%)', margin: 0, padding: '10px 10px 14px', background: '#FBFAF6', color: '#2A241B', boxShadow: '0 14px 28px -10px rgba(40,20,5,.55)', transform: 'rotate(2deg)' }}>
                  <button
                    type="button"
                    onClick={() => setZoomed(true)}
                    aria-label="Agrandir la photo"
                    style={{ display: 'block', width: '100%', padding: 0, border: 0, background: 'none', cursor: 'zoom-in' }}
                  >
                    <img src={d.imageUrl} alt={d.imageAlt ?? annonce.titre} style={{ display: 'block', width: '100%', height: 220, objectFit: 'cover', objectPosition: '40% 50%' }} />
                  </button>
                  {d.lieu && (
                    <figcaption style={{ marginTop: 8, fontFamily: MONO, fontSize: 11, letterSpacing: '.04em', textTransform: 'uppercase', color: '#5E5648' }}>
                      {d.lieu}
                      {d.quand ? ` · ${d.quand}` : ''}
                    </figcaption>
                  )}
                </figure>
              )}
            </div>
          </div>

          {/* ---------- Corps : détails ---------- */}
          <div style={{ padding: `clamp(22px, 4vw, 34px) ${PAD_X}`, display: 'flex', flexDirection: 'column', gap: 30 }}>
            {paragraphs.length > 0 && (
              <section>
                <h3 style={sectionTitle(accent)}>À propos</h3>
                {paragraphs.map((p, i) => (
                  <p key={i} style={{ margin: i === 0 ? 0 : '12px 0 0', fontSize: 17, lineHeight: 1.6 }}>
                    {p}
                  </p>
                ))}
              </section>
            )}

            {d.programme && d.programme.length > 0 && (
              <section>
                <h3 style={sectionTitle(accent)}>Programme</h3>
                <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                  {d.programme.map((step, i) => (
                    <li key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(86px, 120px) 1fr', gap: 14, padding: '10px 0', borderBottom: `1px dashed ${RULE}` }}>
                      <span style={{ fontFamily: MONO, fontSize: 13, fontWeight: 600, color: accent }}>{step.heure}</span>
                      <span style={{ fontSize: 16 }}>{step.titre}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {d.infos && d.infos.length > 0 && (
              <section>
                <h3 style={sectionTitle(accent)}>Informations pratiques</h3>
                <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px 28px' }}>
                  {d.infos.map((info) => (
                    <div key={info.label}>
                      <dt style={{ fontFamily: MONO, fontSize: 10.5, letterSpacing: '.1em', textTransform: 'uppercase', color: MUTED }}>{info.label}</dt>
                      <dd style={{ margin: '4px 0 0', fontSize: 16, lineHeight: 1.4 }}>{info.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            {d.tags && d.tags.length > 0 && (
              <section>
                <h3 style={sectionTitle(accent)}>Mots-clés</h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {d.tags.map((t) => (
                    <span key={t} style={{ fontFamily: MONO, fontSize: 12, padding: '4px 12px', borderRadius: 999, background: '#1E3A6B', color: '#EAF1FF' }}>
                      {t}
                    </span>
                  ))}
                </div>
              </section>
            )}

            {contact && (contact.nom || contact.email || contact.tel) && (
              <section style={{ border: `1px dashed ${RULE}`, borderRadius: 4, padding: '16px 18px' }}>
                <h3 style={sectionTitle(accent)}>Contact</h3>
                {contact.nom && <p style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{contact.nom}</p>}
                {contact.email && (
                  <p style={{ margin: '4px 0 0', fontFamily: MONO, fontSize: 13 }}>
                    <a href={`mailto:${contact.email}`} style={{ color: INK }}>{contact.email}</a>
                  </p>
                )}
                {contact.tel && (
                  <p style={{ margin: '4px 0 0', fontFamily: MONO, fontSize: 13 }}>
                    <a href={`tel:${contact.tel.replace(/\s/g, '')}`} style={{ color: INK }}>{contact.tel}</a>
                  </p>
                )}
              </section>
            )}

            {meta.length > 0 && (
              <p style={{ margin: 0, fontFamily: MONO, fontSize: 11.5, lineHeight: 1.6, color: MUTED }}>{meta.join(' · ')}</p>
            )}

            {actions}
          </div>
        </div>

        {/* ---------- Actions ---------- */}
        <div style={{ flex: '0 0 auto', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, padding: `14px ${PAD_X}`, borderTop: `1px solid ${RULE}`, background: PAPER }}>
          {d.ctaLabel && (
            <a href={d.ctaHref ?? '#'} target="_blank" rel="noopener noreferrer" style={{ ...button, background: accent, color: CREAM }}>
              {d.ctaLabel}
            </a>
          )}
          {/* Objet trouvé / à donner : écrire à l'auteur (le bouton se masque tout seul sinon). */}
          <ContactAuthorButton annonce={annonce} style={{ ...button, background: accent, color: CREAM }} />
          {annonce.eventDate && (
            <button type="button" onClick={() => downloadIcs(annonce)} style={{ ...button, background: 'transparent', color: INK, border: `1px solid ${INK}` }}>
              Ajouter au calendrier
            </button>
          )}
          <button type="button" onClick={requestClose} style={{ ...button, marginLeft: 'auto', background: 'transparent', color: MUTED, border: 0 }}>
            Fermer
          </button>
        </div>
      </div>

      {zoomed && d.imageUrl && (
        <ImageLightbox src={d.imageUrl} alt={d.imageAlt ?? annonce.titre} onClose={() => setZoomed(false)} />
      )}
    </div>,
    document.body,
  )
}
