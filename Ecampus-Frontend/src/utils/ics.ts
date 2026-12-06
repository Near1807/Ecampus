import type { Annonce } from '../types/annonce'

const pad = (n: number) => String(n).padStart(2, '0')
const escapeText = (t: string) =>
  t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')

/**
 * Télécharge un fichier .ics (événement sur toute la journée) pour une annonce qui a une `eventDate`.
 * Journée entière volontairement : le backend ne fournit ni heure de fin ni durée.
 */
export function downloadIcs(annonce: Annonce): void {
  if (!annonce.eventDate) return
  const d = new Date(annonce.eventDate)
  if (Number.isNaN(d.getTime())) return

  const day = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const lieu = annonce.details?.lieu
  const description = annonce.details?.paragraphes?.[0] ?? annonce.descriptionLongue

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//E-CAMpus//FR',
    'BEGIN:VEVENT',
    `UID:${annonce.id}@ecampus`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${day}`,
    `SUMMARY:${escapeText(annonce.titre)}`,
    ...(lieu ? [`LOCATION:${escapeText(lieu)}`] : []),
    ...(description ? [`DESCRIPTION:${escapeText(description)}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ]

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${annonce.id}.ics`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
