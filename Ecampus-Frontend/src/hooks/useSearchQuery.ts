import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'

/** Texte recherché, stocké dans l'URL (/?q=...). Partagé par la TopBar, l'en-tête mobile et Home. */
export function useSearchQuery() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const query = searchParams.get('q') ?? ''

  function setQuery(value: string) {
    navigate(
      { pathname: '/', search: value === '' ? '' : `?q=${encodeURIComponent(value)}` },
      { replace: location.pathname === '/' },
    )
  }

  return { query, setQuery }
}
