import type { ReactNode } from 'react'

/** Плавно раскрывает блок по высоте. Свёрнутое содержимое недоступно с клавиатуры и для скринридера. */
export function Collapse({ open, children, className = '' }: { open: boolean; children: ReactNode; className?: string }) {
  return (
    <div
      inert={!open}
      className={`-mx-1 grid transition-[grid-template-rows,opacity,visibility] ${
        open ? 'visible grid-rows-[1fr] opacity-100 duration-220 ease-out' : 'invisible grid-rows-[0fr] opacity-0 duration-160 ease-in'
      }`}
    >
      <div className={`min-h-0 overflow-hidden px-1 ${className}`}>{children}</div>
    </div>
  )
}
