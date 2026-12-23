import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api'

/** Последние ответы: при возврате экран сразу показывает их и обновляет в фоне. */
const cache = new Map<string, unknown>()
api.session.subscribe(() => cache.clear())

export const forgetQueries = () => cache.clear()

interface State<T> {
  data?: T
  failed: boolean
  loading: boolean
  /** Данные взяты из прошлого показа: появление повторять не нужно. */
  cached: boolean
}

const initial = <T,>(name: string): State<T> => ({
  data: cache.get(name) as T | undefined,
  failed: false,
  loading: true,
  cached: cache.has(name),
})

/** Загружает данные при открытии экрана. `name` должно быть своим у каждого набора данных. */
export function useQuery<T>(name: string, load: () => Promise<T>) {
  const [state, setState] = useState(() => initial<T>(name))
  const loadRef = useRef(load)
  loadRef.current = load
  const request = useRef(0)

  const reload = useCallback(async () => {
    const id = ++request.current
    setState((prev) => ({ ...prev, failed: false, loading: true }))
    try {
      const data = await loadRef.current()
      if (id !== request.current) return
      cache.set(name, data)
      setState((prev) => ({ ...prev, data, failed: false, loading: false }))
    } catch {
      if (id === request.current) setState((prev) => ({ ...prev, failed: true, loading: false }))
    }
  }, [name])

  useEffect(() => {
    void reload()
    const isLive = ['incoming-invite', 'notifications', 'friends', 'games'].includes(name)
    const timer = isLive ? setInterval(() => {
      if (!document.hidden) void reload()
    }, name === 'incoming-invite' ? 2500 : 8000) : undefined
    return () => {
      clearInterval(timer)
      request.current++
    }
  }, [reload, name])

  return { ...state, reload }
}
