import { useEffect, useState } from 'react'

/** Секунд до момента `until` (Date.now()). */
export function useCountdown(until: number) {
  const [now, setNow] = useState(Date.now)
  const left = Math.max(0, Math.ceil((until - now) / 1000))
  useEffect(() => {
    if (left === 0) return
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [left === 0])
  return left
}
