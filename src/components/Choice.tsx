import { useId, type ReactNode } from 'react'
import { Icon } from './Icon'

interface Option<T> {
  value: T
  label: ReactNode
}

interface GroupProps<T> {
  label: string
  options: Option<T>[]
  value: T
  onChange: (value: T) => void
  className?: string
}

/** Кнопки с выбором одного варианта. */
export function ChoiceGroup<T extends string | number | null>({
  label, options, value, onChange, disabled, className = 'grid-cols-3',
}: GroupProps<T> & { disabled?: boolean }) {
  const name = useId()
  return (
    <div role="radiogroup" aria-label={label} className={`grid gap-2 ${className}`}>
      {options.map((option) => (
        <label
          key={String(option.value)}
          className="type-small flex h-11.5 cursor-pointer items-center justify-center gap-2 rounded-lg border border-line text-ink-secondary has-checked:border-line-selected has-checked:bg-selected has-checked:text-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-action-subtle has-disabled:cursor-default has-[:disabled:not(:checked)]:border-line-subtle has-[:disabled:not(:checked)]:text-ink-disabled"
        >
          <input
            type="radio"
            name={name}
            checked={option.value === value}
            disabled={disabled}
            onChange={() => onChange(option.value)}
            className="sr-only"
          />
          {option.label}
        </label>
      ))}
    </div>
  )
}

/** Список с кружками в шторках. */
export function RadioList<T extends string | number>({ label, options, value, onChange }: GroupProps<T>) {
  const name = useId()
  return (
    <fieldset className="flex flex-col">
      <legend className="type-small-strong mb-1.5">{label}</legend>
      {options.map((option) => (
        <label key={option.value} className="type-caption flex h-10 cursor-pointer items-center gap-2">
          <input
            type="radio"
            name={name}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
            className="size-5 cursor-pointer appearance-none rounded-full border border-ink-secondary checked:border-6 checked:border-accent [transition:border-width_120ms_var(--ease-out),border-color_120ms]"
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  )
}

/** Поле, открывающее шторку выбора. */
export function Selector({ label, value, strong, onClick }: { label: string; value: string; strong?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${label}: ${value}`}
      className={`flex w-full cursor-pointer items-center justify-between rounded-lg border border-line px-3 text-left active:bg-card ${
        strong ? 'type-action h-12.5' : 'type-small h-11.5'
      }`}
    >
      {value}
      <Icon name="chevron-right" size={24} stroke={2} />
    </button>
  )
}

export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="type-body flex h-15 cursor-pointer items-center justify-between">
      {label}
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="relative h-7 w-12 cursor-pointer appearance-none rounded-full bg-line transition-colors duration-120 before:absolute before:top-0.75 before:left-0.75 before:size-5.5 before:rounded-full before:bg-bg before:transition-transform before:duration-160 before:ease-in-out checked:bg-action-subtle checked:before:translate-x-5"
      />
    </label>
  )
}
