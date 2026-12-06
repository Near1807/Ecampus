const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** « Vendredi 20 novembre 2026 » */
export function formatDateLong(d = new Date()): string {
  return cap(d.toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))
}

/** « Ven. 20 novembre 2026 » */
export function formatDateShort(d = new Date()): string {
  return cap(d.toLocaleDateString('fr-BE', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }))
}

/** « 12 octobre 2026 » à partir d'une date ISO ; chaîne vide si absente ou invalide. */
export function formatDate(iso?: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('fr-BE', { day: 'numeric', month: 'long', year: 'numeric' })
}

/** « 14:23 » si c'est aujourd'hui, sinon « 3 déc. » */
export function formatMessageTime(iso: string): string {
  const d = new Date(iso)
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' })
}