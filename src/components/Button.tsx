import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router'

type Variant = 'primary' | 'secondary'

const styles = (variant: Variant) =>
  `type-action flex h-15 w-full cursor-pointer items-center justify-center gap-3 rounded-lg px-4 text-on-action ${
    variant === 'primary'
      ? 'bg-action active:bg-action-pressed'
      : 'border border-action-subtle active:bg-card'
  }`

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
}

export function Button({ variant = 'primary', className = '', ...props }: ButtonProps) {
  return <button type="button" className={`${styles(variant)} ${className}`} {...props} />
}

export function ButtonLink({ to, icon, children }: { to: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <Link to={to} className={styles('primary')}>
      {icon && <span className="flex size-8 items-center justify-center text-ink">{icon}</span>}
      {children}
    </Link>
  )
}
