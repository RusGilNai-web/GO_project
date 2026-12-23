export function Spinner({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="shrink-0 animate-spin motion-reduce:hidden text-accent">
      <path d="M12 3a9 9 0 1 1-7.8 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

export function Loading() {
  return (
    <p role="status" className="type-small flex flex-1 animate-appear items-center [animation-delay:250ms] justify-center gap-2 py-10 text-ink-secondary">
      <Spinner />
      Загружаем…
    </p>
  )
}
