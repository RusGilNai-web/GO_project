import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'
import { Spinner } from './Spinner'

type Variant = 'primary' | 'secondary'

const styles = (variant: Variant) =>
  `type-action flex h-15 w-full cursor-pointer items-center justify-center gap-3 rounded-lg px-4 text-on-action ${
    variant === 'primary'
      ? 'bg-action active:bg-action-pressed'
      : 'border border-action-subtle active:bg-card'
  }`

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  icon?: ReactNode
  /** Подпись на время отправки. Кнопка при этом не нажимается. */
  loading?: string | false
}

export function Button({ variant = 'primary', icon, loading, disabled, className = '', children, ...props }: ButtonProps) {
  // Содержимое проявляется при смене состояния, но не при первом показе.
  const [first] = useState(loading)
  const [changed, setChanged] = useState(false)
  if (!changed && loading !== first) setChanged(true)
  return (
    <button
      type="button"
      disabled={disabled || Boolean(loading)}
      aria-busy={Boolean(loading)}
      className={`${styles(variant)} disabled:cursor-default ${
        disabled && !loading ? 'border-transparent! bg-card! text-ink-disabled!' : ''
      } ${className}`}
      {...props}
    >
      <span key={String(loading || 'idle')} className={`flex min-w-0 items-center justify-center gap-3 ${changed ? 'animate-appear [animation-duration:120ms]' : ''}`}>
        {loading ? <Spinner /> : icon}
        {loading || children}
      </span>
    </button>
  )
}

export function ButtonLink({ variant = 'primary', icon, children, ...props }: LinkProps & { variant?: Variant; icon?: ReactNode }) {
  return (
    <Link className={styles(variant)} {...props}>
      {icon}
      {children}
    </Link>
  )
}

const textStyles = 'type-small-strong flex h-11 cursor-pointer items-center justify-center self-center px-4 text-action-subtle'

/** Второстепенное действие под основной кнопкой. */
export function TextButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={`${textStyles} ${className}`} {...props} />
}

export function TextLink({ className = '', ...props }: LinkProps & { className?: string }) {
  return <Link className={`${textStyles} ${className}`} {...props} />
}
