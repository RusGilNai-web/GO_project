import { Icon } from './Icon'

export function SearchField({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
    <div className="flex h-12.5 shrink-0 items-center gap-2 rounded-lg border border-line pr-1 pl-3.5 text-ink-secondary focus-within:border-action-subtle focus-within:ring-1 focus-within:ring-action-subtle">
      <Icon name="search" size={21.3} stroke={2} />
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        enterKeyHint="search"
        className="type-body h-full min-w-0 flex-1 text-ink outline-none placeholder:text-ink-secondary"
      />
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label="Очистить поиск" className="flex size-11 cursor-pointer items-center justify-center">
          <Icon name="x" size={16} stroke={2} />
        </button>
      )}
    </div>
  )
}
