import type { AvatarId, Player } from '../api/types'
import { Icon } from './Icon'

const files = import.meta.glob<string>('../assets/avatars/*.webp', { eager: true, import: 'default' })

export const avatars: { id: AvatarId; label: string }[] = [
  { id: 'default', label: 'Без картинки' },
  { id: 'koi', label: 'Карп' },
  { id: 'crane', label: 'Журавль' },
  { id: 'bamboo', label: 'Бамбук' },
  { id: 'fuji', label: 'Фудзи' },
  { id: 'teapot', label: 'Чайник' },
  { id: 'fan', label: 'Веер' },
  { id: 'stones', label: 'Камни' },
  { id: 'persimmon', label: 'Хурма' },
  { id: 'pine', label: 'Сосна' },
]

interface Props {
  size: number
  avatar?: AvatarId
  kind?: Player['kind']
  className?: string
}

export function Avatar({ size, avatar = 'default', kind = 'human', className = 'bg-avatar text-ink-muted' }: Props) {
  const image = files[`../assets/avatars/${avatar}.webp`]
  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full transition-colors duration-160 ${className}`}
      style={{ width: size, height: size }}
    >
      {image ? (
        <img src={image} alt="" className="size-full object-cover" />
      ) : kind === 'bot' ? (
        <Icon name="bot" size={size * 0.8} stroke={2} />
      ) : (
        <Icon name="user" size={size * 0.533} stroke={size > 100 ? undefined : 2} />
      )}
    </span>
  )
}
