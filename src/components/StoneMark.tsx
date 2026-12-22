import type { Color } from '../api/types'

export function StoneMark({ color }: { color: Color }) {
  return (
    <span
      aria-hidden
      className={`size-3.5 shrink-0 rounded-full border border-stone-black ${
        color === 'black' ? 'bg-stone-black' : 'bg-stone-white'
      }`}
    />
  )
}
