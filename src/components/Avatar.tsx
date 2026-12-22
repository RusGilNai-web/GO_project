import type { Player } from '../api/types'
import { Icon } from './Icon'

interface Props {
  kind: Player['kind']
  className?: string
  iconScale?: number
}

export function Avatar({ kind, className = 'size-10 bg-avatar text-ink-muted', iconScale = 1 }: Props) {
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full ${className}`}>
      {kind === 'bot' ? <Icon name="bot" scale={0.86 * iconScale} /> : <Icon name="user" scale={iconScale} />}
    </span>
  )
}
