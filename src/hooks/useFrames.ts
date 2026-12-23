import { useEffect, useState } from 'react'

/** Номер текущего кадра: 0 — начальная позиция, waits.length — итог. Без `play` сразу показывает итог. */
export function useFrames(waits: number[], play: boolean) {
  const last = waits.length
  const [frame, setFrame] = useState(play ? 0 : last)
  useEffect(() => {
    if (frame >= last) return
    const timer = setTimeout(() => setFrame(frame + 1), waits[frame])
    return () => clearTimeout(timer)
  }, [frame, last, waits])
  return frame
}
