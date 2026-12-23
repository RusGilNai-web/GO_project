import { useEffect, useState, type ReactNode } from 'react'

/** Показывает содержимое ещё 140 мс после того, как оно стало не нужно, чтобы оно успело уйти. */
export function Presence({ show, children, className = '' }: { show: boolean; children: ReactNode; className?: string }) {
  const [last, setLast] = useState<ReactNode>(null)
  const [mounted, setMounted] = useState(show)
  if (show && !mounted) setMounted(true)
  if (show && last !== children) setLast(children)

  useEffect(() => {
    if (show) return
    const timer = setTimeout(() => setMounted(false), 140)
    return () => clearTimeout(timer)
  }, [show])

  if (!mounted) return null
  return (
    <div inert={!show} className={`${show ? 'animate-rise' : 'animate-[leave_140ms_var(--ease-in)_forwards]'} ${className}`}>
      {show ? children : last}
    </div>
  )
}
