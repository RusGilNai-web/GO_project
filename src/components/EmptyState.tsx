import type { ReactNode } from 'react'

const files = import.meta.glob<string>('../assets/art/*.webp', { eager: true, import: 'default' })

export type ArtName =
  | 'home' | 'guest' | 'no-friends' | 'not-found' | 'invite' | 'offline' | 'mail-failed' | 'quiet-bell'
  | 'mountains' | 'branch' | 'bowl-black' | 'bowl-white'

export const art = (name: ArtName) => files[`../assets/art/${name}.webp`]!

interface Props {
  image: ArtName
  /** Ширина и высота картинки из макета. */
  width: number
  height: number
  title?: string
  text?: string
  large?: boolean
  className?: string
  children?: ReactNode
}

/** Иллюстрация проявляется чуть раньше подписи. */
export function EmptyState({ image, width, height, title, text, large, className = 'gap-5', children }: Props) {
  return (
    <div className={`flex flex-col items-center text-center text-balance ${className}`}>
      <img src={art(image)} alt="" width={width} height={height} className="animate-appear [animation-duration:260ms]" />
      <div className="flex animate-appear flex-col gap-1 [animation-delay:80ms]">
        {title && <h2 className={large ? 'type-compact' : 'type-section'}>{title}</h2>}
        {text && <p className={`type-small text-ink-secondary ${title ? '' : 'tracking-[0.02em]'}`}>{text}</p>}
      </div>
      {children}
    </div>
  )
}

/** Короткое сообщение без картинки с одним действием. */
export function Message({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <div role="alert" className="flex flex-1 animate-appear flex-col items-center justify-center gap-1 text-center">
      <h2 className="type-section">{title}</h2>
      {text && <p className="type-small text-ink-secondary">{text}</p>}
      {children && <div className="mt-3 w-full max-w-[343px]">{children}</div>}
    </div>
  )
}
