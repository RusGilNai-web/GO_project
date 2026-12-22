import { useCallback, useEffect, useRef, useState } from 'react'

interface State<T> {
  data?: T
  failed: boolean
  loading: boolean
}

/** Загружает данные при открытии экрана. При повторной загрузке прежние данные остаются. */
export function useQuery<T>(load: () => Promise<T>, key: unknown = null) {
  const [state, setState] = useState<State<T>>({ failed: false, loading: true })
  const loadRef = useRef(load)
  loadRef.current = load
  const request = useRef(0)

  const reload = useCallback(async () => {
    const id = ++request.current
    setState((prev) => ({ ...prev, failed: false, loading: true }))
    try {
      const data = await loadRef.current()
      if (id === request.current) setState({ data, failed: false, loading: false })
    } catch {
      if (id === request.current) setState((prev) => ({ ...prev, failed: true, loading: false }))
    }
  }, [])

  useEffect(() => {
    void reload()
    return () => {
      request.current++
    }
  }, [reload, key])

  return { ...state, reload }
}
