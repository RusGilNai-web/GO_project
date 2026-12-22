import type { Color } from '../api/types'

export function StoneMark({ color, className = 'size-3.5' }: { color: Color; className?: string }) {
  return (
    <span
      aria-hidden
      className={`shrink-0 rounded-full border border-stone-black ${
        color === 'black' ? 'bg-stone-black' : 'bg-stone-white'
      } ${className}`}
    />
  )
}
