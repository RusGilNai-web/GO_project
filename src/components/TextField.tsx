import { useId, useState, type InputHTMLAttributes } from 'react'
import { Icon } from './Icon'

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  hint?: string
  error?: string | false | null
}

export function TextField({ label, hint, error, type, disabled, className = '', ...props }: Props) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  const password = type === 'password'
  const note = error || hint

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <label htmlFor={id} className="type-small-strong">
        {label}
      </label>
      <div
        className={`flex h-11.5 items-center rounded-lg border pl-3.25 focus-within:border-action-subtle focus-within:ring-1 focus-within:ring-action-subtle ${
          error ? 'border-negative' : 'border-line'
        } ${disabled ? 'border-line-subtle bg-card' : ''}`}
      >
        <input
          id={id}
          type={password && visible ? 'text' : type}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={note ? `${id}-note` : undefined}
          className="type-small h-full min-w-0 flex-1 pr-3 outline-none placeholder:text-ink-secondary disabled:text-ink-disabled"
          {...props}
        />
        {password ? (
          <button
            type="button"
            disabled={disabled}
            onClick={() => setVisible(!visible)}
            aria-label={visible ? 'Скрыть пароль' : 'Показать пароль'}
            className="mr-1.5 flex size-11 shrink-0 cursor-pointer items-center justify-center text-action-subtle"
          >
            <Icon key={String(visible)} name={visible ? 'eye-off' : 'eye'} size={24} className="animate-appear [animation-duration:100ms]" />
          </button>
        ) : (
          error && <Icon name="exclamation-circle" size={18.7} stroke={1.5} className="mr-3 text-negative" />
        )}
      </div>
      {note && (
        <p key={note} id={`${id}-note`} role={error ? 'alert' : undefined} className={`type-caption ${error ? 'animate-appear [animation-duration:150ms]' : ''} ${error ? 'text-negative' : 'text-ink-secondary'}`}>
          {note}
        </p>
      )}
    </div>
  )
}
