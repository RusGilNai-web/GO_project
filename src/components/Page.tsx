import type { ReactNode } from 'react'
import { Icon } from './Icon'

interface HeaderProps {
  title?: string
  onBack: () => void
  right?: ReactNode
}

export function Header({ title, onBack, right }: HeaderProps) {
  return (
    <header className="flex h-11 shrink-0 items-center gap-1">
      <button type="button" onClick={onBack} aria-label="Назад" className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
        <Icon name="back" size={21.3} stroke={2.5} />
      </button>
      {title && <h1 className="type-compact truncate">{title}</h1>}
      {right && <div className="ml-auto flex shrink-0 items-center gap-2 max-[359px]:-mr-2 max-[359px]:gap-0">{right}</div>}
    </header>
  )
}

interface PageProps extends Partial<HeaderProps> {
  /** Заголовок вкладки, если в шапке его нет. */
  documentTitle?: string
  children: ReactNode
  /** Содержимое нижней панели с действиями. */
  bottom?: ReactNode
  bottomClassName?: string
  className?: string
}

/** Каркас экрана: шапка, содержимое, закреплённая нижняя панель. */
export function Page({ title, documentTitle = title, onBack, right, children, bottom, bottomClassName, className = '' }: PageProps) {
  return (
    <div className="app-column">
      <title>{documentTitle ? `${documentTitle} — Гошка` : 'Гошка'}</title>
      <main className={`flex flex-1 flex-col px-4 pt-6 pb-6 ${className}`}>
        {onBack && <Header title={title} onBack={onBack} right={right} />}
        {children}
      </main>
      {bottom && <BottomPanel className={bottomClassName}>{bottom}</BottomPanel>}
    </div>
  )
}

export function BottomPanel({ children, className = 'gap-3 pb-6' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`sticky bottom-(--keyboard,0px) z-10 flex transition-[bottom] duration-250 ease-out flex-col rounded-t-2xl bg-bg px-4 pt-4 shadow-bottom ${className}`}>
      {children}
    </div>
  )
}
