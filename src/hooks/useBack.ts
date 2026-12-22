import { useLocation, useNavigate } from 'react-router'

/** Возврат на предыдущий экран, а при прямом заходе по ссылке — на `fallback`. */
export function useBack(fallback = '/') {
  const navigate = useNavigate()
  const { key } = useLocation()
  return () => (key === 'default' ? navigate(fallback, { replace: true }) : navigate(-1))
}
