import type { useCopy } from '../hooks/useCopy'
import { Icon } from './Icon'

/** Копируются только цифры. */
export function CopyId({ id, copied }: { id: number; copied: ReturnType<typeof useCopy> }) {
  const done = copied.status === 'copied'
  return (
    <button
      type="button"
      onClick={copied.copy}
      aria-label={done ? 'ID скопирован' : `Скопировать ID ${id}`}
      className={`type-small flex h-11 cursor-pointer items-center gap-1.5 ${done ? 'text-accent' : 'text-ink-secondary'}`}
    >
      ID {id}
      <Icon key={String(done)} name={done ? 'check' : 'copy'} size={20} className="animate-appear text-accent [animation-duration:100ms]" />
    </button>
  )
}
